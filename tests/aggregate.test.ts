import { describe, expect, it } from 'vitest';
import { buildReport } from '../src/core/aggregate.ts';
import { buildPriceTable } from '../src/core/pricing/price.ts';
import type { PlanSetting, SourceStatus } from '../src/core/report-types.ts';
import type { UsageEvent } from '../src/core/types.ts';

const table = buildPriceTable({
  'claude-opus-5-5': { input_cost_per_token: 4e-6, output_cost_per_token: 2e-5, cache_read_input_token_cost: 2e-7 },
});

const local = (y: number, mo: number, d: number, h: number) => new Date(y, mo - 1, d, h, 30).getTime();

function ev(over: Partial<UsageEvent>): UsageEvent {
  return {
    key: Math.random().toString(36),
    source: 'claude-code',
    ts: local(2026, 11, 2, 9),
    model: 'claude-opus-5-5',
    sessionId: 's1',
    project: '/home/dev/app',
    input: 100,
    output: 10,
    cacheRead: 1000,
    cacheWrite5m: 0,
    cacheWrite1h: 0,
    reasoning: 0,
    webSearches: 0,
    fast: false,
    recordedCost: null,
    ...over,
  };
}

const plans: PlanSetting[] = [
  { provider: 'anthropic', active: true, name: 'Ultra', monthlyUsd: 200, detected: true },
  { provider: 'openai', active: false, name: 'API', monthlyUsd: null, detected: false },
];

const sources: Omit<SourceStatus, 'plan'>[] = [
  { id: 'claude-code', found: true, files: 1, events: 3, duplicates: 0, error: null },
  { id: 'codex', found: true, files: 1, events: 1, duplicates: 0, error: null },
  { id: 'opencode', found: true, files: 1, events: 1, duplicates: 0, error: null },
];

function build(events: UsageEvent[]) {
  return buildReport({
    events,
    sources,
    plans,
    pricing: { table, origin: 'snapshot', fetchedAt: null },
    home: '/home/dev',
    demo: false,
    now: local(2026, 12, 4, 12),
  });
}

describe('buildReport', () => {
  it('sums requests per local day, source, model and project with API-equivalent cost', () => {
    const report = build([ev({}), ev({}), ev({ ts: local(2026, 11, 3, 23) })]);
    const nov2 = report.facts.filter((f) => f.d === '2026-11-02');
    expect(nov2).toHaveLength(1);
    expect(nov2[0]).toMatchObject({ s: 'claude-code', n: 2, i: 200, o: 20, cr: 2000, b: 'plan' });
    expect(nov2[0]?.c).toBeCloseTo(2 * (100 * 4e-6 + 10 * 2e-5 + 1000 * 2e-7), 12);
    expect(nov2[0]?.nc).toBeCloseTo(2 * (1100 * 4e-6 + 10 * 2e-5), 12);
    expect(report.projects[nov2[0]?.p ?? -1]).toBe('~/app');
  });

  it('bills a source per token when its provider has no active plan', () => {
    const report = build([ev({ source: 'codex', model: 'claude-opus-5-5' })]);
    expect(report.facts[0]?.b).toBe('api');
    expect(report.sources.find((s) => s.id === 'codex')?.plan).toBeNull();
    expect(report.sources.find((s) => s.id === 'claude-code')?.plan).toBe('anthropic');
  });

  it('keeps per-request billing from the source and records real spend', () => {
    const report = build([ev({ source: 'opencode', model: 'x/unknown', recordedCost: 0.5, billing: 'api' })]);
    expect(report.facts[0]).toMatchObject({ b: 'api', c: 0.5, real: 0.5 });
  });

  it('lists models it could not price instead of counting them as free', () => {
    const report = build([ev({ model: 'mystery-1', input: 50, output: 5, cacheRead: 0 })]);
    expect(report.facts[0]?.c).toBe(0);
    expect(report.pricing.unpriced).toEqual([{ model: 'mystery-1', source: 'claude-code', tokens: 55, requests: 1 }]);
  });

  it('builds hourly activity and per-session summaries', () => {
    const report = build([ev({ sessionId: 'a' }), ev({ sessionId: 'a', ts: local(2026, 11, 2, 11) }), ev({ sessionId: 'b' })]);
    expect(report.hours.find((h) => h.h === 9)).toMatchObject({ d: '2026-11-02', n: 2 });
    const a = report.sessions.find((s) => s.id === 'a');
    expect(a).toMatchObject({ n: 2, m: 'claude-opus-5-5', start: local(2026, 11, 2, 9), end: local(2026, 11, 2, 11) });
  });
});
