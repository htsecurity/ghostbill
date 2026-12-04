import { spawn } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createApp } from './core/app.ts';
import { cacheDir, configDir } from './core/paths.ts';
import type { Report, SourceId } from './core/report-types.ts';
import { defaultRoots } from './core/scan/discover.ts';
import { createDashboardServer, listen } from './server/server.ts';
import pkg from '../package.json' with { type: 'json' };

const DEFAULT_PORT = 4317;

const HELP = `ghostbill ${pkg.version}
See every token your AI coding tools burn, and the API bill your subscription is hiding.

Usage: ghostbill [options]

Options:
  -p, --port <n>   Port for the local dashboard (default ${DEFAULT_PORT}, next free one if taken)
      --no-open    Do not open the browser
      --json       Print a JSON summary and exit (no server)
      --offline    Do not download current prices; use the bundled snapshot
      --fresh      Ignore the scan cache and re-read every log
      --demo       Show synthetic data (safe for screenshots)
  -v, --version    Print the version
  -h, --help       Show this help

Everything runs on your machine. The only network request is the public price list from LiteLLM
(skip it with --offline).`;

const SOURCE_NAMES: Record<SourceId, string> = {
  'claude-code': 'Claude Code',
  cowork: 'Claude Cowork',
  codex: 'Codex',
  opencode: 'OpenCode',
};

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const int = new Intl.NumberFormat('en-US');

function write(line = ''): void {
  process.stdout.write(`${line}\n`);
}

function summarize(report: Report) {
  const bySource = new Map<SourceId, { requests: number; tokens: number; cost: number }>();
  for (const f of report.facts) {
    const s = bySource.get(f.s) ?? { requests: 0, tokens: 0, cost: 0 };
    bySource.set(f.s, { requests: s.requests + f.n, tokens: s.tokens + f.i + f.o + f.cr + f.cw, cost: s.cost + f.c });
  }
  const total = [...bySource.values()].reduce((a, s) => ({ requests: a.requests + s.requests, tokens: a.tokens + s.tokens, cost: a.cost + s.cost }), { requests: 0, tokens: 0, cost: 0 });
  return { bySource, total };
}

function printSummary(report: Report): void {
  const { bySource, total } = summarize(report);
  write();
  for (const source of report.sources) {
    const s = bySource.get(source.id);
    const name = SOURCE_NAMES[source.id].padEnd(14);
    if (!source.found) {
      write(`  ${name} not found`);
      continue;
    }
    write(`  ${name} ${int.format(s?.requests ?? 0).padStart(9)} requests  ${usd.format(s?.cost ?? 0).padStart(10)} at API prices`);
  }
  write(`  ${'Total'.padEnd(14)} ${int.format(total.requests).padStart(9)} requests  ${usd.format(total.cost).padStart(10)}  (${int.format(total.tokens)} tokens)`);
  if (report.pricing.unpriced.length > 0) write(`  ${report.pricing.unpriced.length} model(s) have no public price and are not included in the totals.`);
  write();
}

function openBrowser(url: string): void {
  const [cmd, args] =
    process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : ['xdg-open', [url]];
  const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
  child.on('error', () => write(`  Open ${url} in your browser.`));
  child.unref();
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      port: { type: 'string', short: 'p' },
      'no-open': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      offline: { type: 'boolean', default: false },
      fresh: { type: 'boolean', default: false },
      demo: { type: 'boolean', default: false },
      version: { type: 'boolean', short: 'v', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    strict: true,
  });
  if (values.help) return write(HELP);
  if (values.version) return write(pkg.version);

  const port = values.port === undefined ? DEFAULT_PORT : Number(values.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid port: ${values.port ?? ''}`);

  const home = os.homedir();
  const env = process.env;
  const app = createApp({
    roots: defaultRoots(env, home, process.platform),
    cacheDir: cacheDir(env, home, process.platform),
    configDir: configDir(env, home, process.platform),
    home,
    env,
    offline: values.offline,
    demo: values.demo,
    fresh: values.fresh,
  });

  if (values.json) {
    const report = await app.refresh();
    const { bySource, total } = summarize(report);
    write(JSON.stringify({ generatedAt: report.generatedAt, demo: report.demo, plans: report.plans, total, sources: Object.fromEntries(bySource), unpriced: report.pricing.unpriced }, null, 2));
    return;
  }

  const webDir = fileURLToPath(new URL(import.meta.url.endsWith('.ts') ? '../dist/web/' : './web/', import.meta.url));
  const server = createDashboardServer(app, webDir.replace(/[/\\]$/, ''));
  const bound = await listen(server, port);
  const url = `http://127.0.0.1:${bound}`;
  write(`\n  ghostbill ${pkg.version}${values.demo ? '  (demo data)' : ''}`);
  write(`  Dashboard: ${url}`);
  write('  Reading your AI tool logs...');
  if (!values['no-open']) openBrowser(url);

  const started = Date.now();
  const report = await app.refresh();
  write(`  Done in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
  printSummary(report);
  write('  Press Ctrl+C to stop.');

  const stop = (): void => {
    server.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((error: unknown) => {
  console.error(`ghostbill: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
