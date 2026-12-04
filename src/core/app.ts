import { buildReport } from './aggregate.ts';
import { loadConfig, saveConfig, type Config } from './config.ts';
import { DEMO_PLANS, demoEvents, demoSources } from './demo.ts';
import { detectAnthropicPlan, detectOpenAiPlan, readClaudeJson, resolvePlans } from './plans.ts';
import { loadPricing, type LoadedPricing } from './pricing/load.ts';
import type { Report, ScanStatus } from './report-types.ts';
import type { SourceRoots } from './scan/discover.ts';
import { scan } from './scan/index.ts';

export interface AppOptions {
  roots: SourceRoots;
  cacheDir: string;
  configDir: string;
  home: string;
  env: Record<string, string | undefined>;
  offline: boolean;
  demo: boolean;
  fresh: boolean;
}

export interface App {
  status(): ScanStatus;
  report(): Report | null;
  /** Rescans (incrementally) unless a scan finished less than `maxAgeMs` ago. */
  refresh(maxAgeMs?: number): Promise<Report>;
  config(): Promise<Config>;
  saveConfig(config: Config): Promise<Report>;
}

const PRICE_TTL_MS = 6 * 60 * 60 * 1000;

export function createApp(opts: AppOptions): App {
  let status: ScanStatus = { phase: 'idle', filesDone: 0, filesTotal: 0, bytesDone: 0, bytesTotal: 0, startedAt: null, finishedAt: null, error: null };
  let latest: Report | null = null;
  let running: Promise<Report> | null = null;
  let pricing: { loaded: LoadedPricing; at: number } | null = null;
  let firstRun = true;

  const setStatus = (patch: Partial<ScanStatus>): void => {
    status = { ...status, ...patch };
  };

  async function prices(): Promise<LoadedPricing> {
    if (pricing === null || Date.now() - pricing.at > PRICE_TTL_MS) {
      pricing = { loaded: await loadPricing({ cacheDir: opts.cacheDir, offline: opts.offline || opts.demo }), at: Date.now() };
    }
    return pricing.loaded;
  }

  async function run(): Promise<Report> {
    const now = Date.now();
    setStatus({ phase: 'discovering', startedAt: now, finishedAt: null, error: null });
    const config = await loadConfig(opts.configDir);

    if (opts.demo) {
      const events = demoEvents(now);
      setStatus({ phase: 'pricing' });
      return buildReport({ events, sources: demoSources(events), plans: DEMO_PLANS, pricing: await prices(), home: opts.home, demo: true, now });
    }

    const pricingPromise = prices();
    const scanned = await scan({
      roots: opts.roots,
      cacheDir: opts.cacheDir,
      fresh: opts.fresh && firstRun,
      onProgress: (p) => setStatus({ phase: 'scanning', ...p }),
    });
    firstRun = false;
    setStatus({ phase: 'pricing' });
    const detected = [detectAnthropicPlan(await readClaudeJson(opts.home, opts.env)), detectOpenAiPlan(scanned.codexPlanType)];
    return buildReport({
      events: scanned.events,
      sources: scanned.sources,
      plans: resolvePlans(detected, config.plans),
      pricing: await pricingPromise,
      home: opts.home,
      demo: false,
      now,
    });
  }

  function refresh(maxAgeMs = 0): Promise<Report> {
    if (running !== null) return running;
    if (latest !== null && status.finishedAt !== null && Date.now() - status.finishedAt < maxAgeMs) return Promise.resolve(latest);
    running = run()
      .then((report) => {
        latest = report;
        setStatus({ phase: 'ready', finishedAt: Date.now() });
        return report;
      })
      .catch((error: unknown) => {
        setStatus({ phase: 'error', finishedAt: Date.now(), error: error instanceof Error ? error.message : String(error) });
        throw error;
      })
      .finally(() => {
        running = null;
      });
    return running;
  }

  return {
    status: () => status,
    report: () => latest,
    refresh,
    config: () => loadConfig(opts.configDir),
    async saveConfig(config) {
      await saveConfig(opts.configDir, config);
      return refresh();
    },
  };
}
