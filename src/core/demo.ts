import type { PlanSetting, SourceStatus } from './report-types.ts';
import type { UsageEvent } from './types.ts';

/**
 * Synthetic usage for screenshots and trying the dashboard without any logs.
 * Deterministic (seeded) so the same day always renders the same demo.
 */

const DAY_MS = 86_400_000;
const DAYS = 150;
const PROJECTS = ['~/code/acme-web', '~/code/billing-api', '~/code/mobile-app', '~/code/data-pipeline', '~/code/design-system', '~/side/ghost-blog', '~/side/game-jam'];

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rand = () => number;
const between = (r: Rand, min: number, max: number): number => Math.round(min + r() * (max - min));
function pick<T>(r: Rand, items: readonly T[]): T {
  const item = items[Math.floor(r() * items.length)];
  if (item === undefined) throw new Error('pick from empty list');
  return item;
}

interface SessionSpec {
  source: UsageEvent['source'];
  model: string;
  project: string;
  start: number;
  requests: number;
}

function claudeRequests(r: Rand, spec: SessionSpec, id: string): UsageEvent[] {
  const events: UsageEvent[] = [];
  let context = between(r, 18_000, 30_000);
  for (let i = 0; i < spec.requests; i++) {
    const written = between(r, 400, 9000);
    context = Math.min(context + written, 600_000);
    events.push({
      key: `${id}:${i}`,
      source: spec.source,
      ts: spec.start + i * between(r, 8_000, 70_000),
      model: spec.model,
      sessionId: id,
      project: spec.project,
      input: between(r, 1, 40),
      output: between(r, 80, 2600),
      cacheRead: context,
      cacheWrite5m: 0,
      cacheWrite1h: written,
      reasoning: between(r, 0, 600),
      webSearches: r() < 0.02 ? 1 : 0,
      fast: false,
      recordedCost: null,
    });
  }
  return events;
}

function codexRequests(r: Rand, spec: SessionSpec, id: string): UsageEvent[] {
  return Array.from({ length: spec.requests }, (_, i) => ({
    key: `${id}:${i}`,
    source: 'codex' as const,
    ts: spec.start + i * between(r, 10_000, 90_000),
    model: spec.model,
    sessionId: id,
    project: spec.project,
    input: between(r, 300, 6000),
    output: between(r, 60, 1800),
    cacheRead: between(r, 20_000, 220_000),
    cacheWrite5m: 0,
    cacheWrite1h: 0,
    reasoning: between(r, 0, 900),
    webSearches: 0,
    fast: false,
    recordedCost: null,
  }));
}

function openCodeRequests(r: Rand, spec: SessionSpec, id: string): UsageEvent[] {
  return Array.from({ length: spec.requests }, (_, i) => {
    const free = spec.model.endsWith('-free');
    return {
      key: `${id}:${i}`,
      source: 'opencode' as const,
      ts: spec.start + i * between(r, 10_000, 60_000),
      model: spec.model,
      sessionId: id,
      project: spec.project,
      input: between(r, 1000, 9000),
      output: between(r, 100, 900),
      cacheRead: between(r, 0, 60_000),
      cacheWrite5m: 0,
      cacheWrite1h: 0,
      reasoning: between(r, 0, 1200),
      webSearches: 0,
      fast: false,
      recordedCost: free ? 0 : Number((r() * 0.03).toFixed(5)),
      billing: free ? ('free' as const) : ('api' as const),
      planProvider: null,
    };
  });
}

function sessionFor(r: Rand, dayStart: number): SessionSpec {
  const roll = r();
  const start = dayStart + between(r, 8, 23) * 3_600_000 + between(r, 0, 59) * 60_000;
  const project = pick(r, PROJECTS);
  if (roll < 0.62) return { source: 'claude-code', model: r() < 0.88 ? 'claude-opus-5-5' : pick(r, ['claude-fable-5-2', 'claude-sonnet-5-5', 'claude-haiku-5-5']), project, start, requests: between(r, 30, 320) };
  if (roll < 0.8) return { source: 'codex', model: pick(r, ['gpt-6.2-sol', 'gpt-6.2-sol', 'gpt-6.1-terra']), project, start, requests: between(r, 10, 120) };
  if (roll < 0.9) return { source: 'cowork', model: 'claude-opus-5-5', project: 'Claude Cowork', start, requests: between(r, 20, 160) };
  return { source: 'opencode', model: pick(r, ['google/gemini-4-hydrogen', 'deepseek/deepseek-v4-flash', 'beam-free']), project, start, requests: between(r, 5, 60) };
}

export function demoEvents(now: number): UsageEvent[] {
  const r = rng(Math.floor(now / DAY_MS));
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const events: UsageEvent[] = [];
  for (let d = DAYS; d >= 0; d--) {
    const dayStart = today.getTime() - d * DAY_MS;
    const weekday = new Date(dayStart).getDay();
    const ramp = 0.35 + 0.65 * (1 - d / DAYS);
    const busy = (weekday === 0 || weekday === 6 ? 0.45 : 1) * ramp;
    const sessions = Math.max(0, Math.round((2 + r() * 9) * busy) - (r() < 0.08 ? 4 : 0));
    for (let s = 0; s < sessions; s++) {
      const spec = sessionFor(r, dayStart);
      if (spec.start > now) continue;
      const id = `demo-${d}-${s}`;
      const batch =
        spec.source === 'codex' ? codexRequests(r, spec, id) : spec.source === 'opencode' ? openCodeRequests(r, spec, id) : claudeRequests(r, spec, id);
      events.push(...batch.filter((e) => e.ts <= now));
    }
  }
  return events;
}

export function demoSources(events: UsageEvent[]): Omit<SourceStatus, 'plan'>[] {
  const ids = ['claude-code', 'cowork', 'codex', 'opencode'] as const;
  return ids.map((id) => {
    const count = events.filter((e) => e.source === id).length;
    return { id, found: true, files: new Set(events.filter((e) => e.source === id).map((e) => e.sessionId)).size, events: count, duplicates: Math.round(count * 0.06), error: null };
  });
}

export const DEMO_PLANS: PlanSetting[] = [
  { provider: 'anthropic', active: true, name: 'Ultra', monthlyUsd: 200, detected: true },
  { provider: 'openai', active: true, name: 'Plus', monthlyUsd: 20, detected: true },
];
