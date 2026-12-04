import { priceEvent } from './pricing/price.ts';
import type { LoadedPricing } from './pricing/load.ts';
import type { Billing, Fact, HourFact, PlanSetting, Provider, Report, SessionSummary, SourceId, SourceStatus, UnpricedModel } from './report-types.ts';
import { totalTokens } from './sources/util.ts';
import type { UsageEvent } from './types.ts';

interface BuildInput {
  events: UsageEvent[];
  sources: Omit<SourceStatus, 'plan'>[];
  plans: PlanSetting[];
  pricing: LoadedPricing;
  home: string;
  demo: boolean;
  now: number;
}

/** Which subscription covers each tool when the user has one. */
const SOURCE_PROVIDER: Record<SourceId, Provider | null> = {
  'claude-code': 'anthropic',
  cowork: 'anthropic',
  codex: 'openai',
  opencode: null,
};

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function localDay(ts: number): { day: string; hour: number } {
  const d = new Date(ts);
  return { day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, hour: d.getHours() };
}

function displayProject(path: string, home: string): string {
  if (home.length > 1 && (path === home || path.startsWith(`${home}/`) || path.startsWith(`${home}\\`))) {
    return `~${path.slice(home.length)}`;
  }
  return path;
}

interface SessionAcc extends SessionSummary {
  models: Map<string, number>;
}

export function buildReport({ events, sources, plans, pricing, home, demo, now }: BuildInput): Report {
  const activePlans = new Set(plans.filter((p) => p.active).map((p) => p.provider));
  const sourcePlan = (id: SourceId): Provider | null => {
    const provider = SOURCE_PROVIDER[id];
    return provider !== null && activePlans.has(provider) ? provider : null;
  };

  const projectIndex = new Map<string, number>();
  const projects: string[] = [];
  const facts = new Map<string, Fact>();
  const hours = new Map<string, HourFact>();
  const sessions = new Map<string, SessionAcc>();
  const unpriced = new Map<string, UnpricedModel>();

  for (const e of events) {
    const { day, hour } = localDay(e.ts);
    const label = displayProject(e.project, home);
    let p = projectIndex.get(label);
    if (p === undefined) {
      p = projects.length;
      projects.push(label);
      projectIndex.set(label, p);
    }
    const billing: Billing = e.billing ?? (sourcePlan(e.source) !== null ? 'plan' : 'api');
    const { cost, noCacheCost, parts, priced } = priceEvent(e, pricing.table);
    const tokens = totalTokens(e);
    const real = e.recordedCost ?? 0;

    const factKey = `${day}|${e.source}|${e.model}|${p}|${billing}`;
    const fact = facts.get(factKey) ?? { d: day, s: e.source, m: e.model, p, b: billing, n: 0, i: 0, o: 0, cr: 0, cw: 0, r: 0, c: 0, nc: 0, real: 0, k: [0, 0, 0, 0] };
    facts.set(factKey, {
      ...fact,
      n: fact.n + 1,
      i: fact.i + e.input,
      o: fact.o + e.output,
      cr: fact.cr + e.cacheRead,
      cw: fact.cw + e.cacheWrite5m + e.cacheWrite1h,
      r: fact.r + e.reasoning,
      c: fact.c + cost,
      nc: fact.nc + noCacheCost,
      real: fact.real + real,
      k: [fact.k[0] + parts[0], fact.k[1] + parts[1], fact.k[2] + parts[2], fact.k[3] + parts[3]],
    });

    const hourKey = `${day}|${hour}|${e.source}`;
    const h = hours.get(hourKey) ?? { d: day, h: hour, s: e.source, n: 0, t: 0, c: 0 };
    hours.set(hourKey, { ...h, n: h.n + 1, t: h.t + tokens, c: h.c + cost });

    const sessionKey = `${e.source}|${e.sessionId}`;
    const s = sessions.get(sessionKey) ?? { id: e.sessionId, s: e.source, p, m: e.model, start: e.ts, end: e.ts, n: 0, t: 0, c: 0, models: new Map<string, number>() };
    s.models.set(e.model, (s.models.get(e.model) ?? 0) + 1);
    sessions.set(sessionKey, { ...s, start: Math.min(s.start, e.ts), end: Math.max(s.end, e.ts), n: s.n + 1, t: s.t + tokens, c: s.c + cost });

    if (!priced) {
      const key = `${e.source}|${e.model}`;
      const u = unpriced.get(key) ?? { model: e.model, source: e.source, tokens: 0, requests: 0 };
      unpriced.set(key, { ...u, tokens: u.tokens + tokens, requests: u.requests + 1 });
    }
  }

  const sessionList: SessionSummary[] = [...sessions.values()].map(({ models, ...summary }) => {
    const top = [...models.entries()].sort((a, b) => b[1] - a[1])[0];
    return { ...summary, m: top?.[0] ?? summary.m };
  });

  return {
    version: 1,
    generatedAt: new Date(now).toISOString(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    demo,
    sources: sources.map((s) => ({ ...s, plan: sourcePlan(s.id) })),
    plans,
    pricing: { origin: pricing.origin, fetchedAt: pricing.fetchedAt, unpriced: [...unpriced.values()].sort((a, b) => b.tokens - a.tokens) },
    projects,
    facts: [...facts.values()].sort((a, b) => a.d.localeCompare(b.d)),
    hours: [...hours.values()],
    sessions: sessionList.sort((a, b) => b.c - a.c),
  };
}
