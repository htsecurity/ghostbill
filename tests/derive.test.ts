import { describe, expect, it } from 'vitest';
import type { Fact, Report } from '../src/core/report-types.ts';
import { addDays, cumulative, daily, filterFacts, maskedProjects, planCost, rangeBounds, tokenMix, totals } from '../web/src/lib/derive.ts';

function fact(over: Partial<Fact>): Fact {
  return { d: '2026-11-01', s: 'claude-code', m: 'claude-opus-5-5', p: 0, b: 'plan', n: 1, i: 1, o: 1, cr: 1, cw: 1, r: 0, c: 1, nc: 2, real: 0, k: [0.25, 0.25, 0.25, 0.25], ...over };
}

function report(facts: Fact[]): Report {
  return {
    version: 1,
    generatedAt: '2026-12-04T12:00:00Z',
    timezone: 'Europe/Madrid',
    demo: false,
    sources: [],
    plans: [
      { provider: 'anthropic', active: true, name: 'Ultra', monthlyUsd: 200, detected: true },
      { provider: 'openai', active: true, name: 'Plus', monthlyUsd: 20, detected: true },
    ],
    pricing: { origin: 'live', fetchedAt: null, unpriced: [] },
    projects: ['~/app'],
    facts,
    hours: [],
    sessions: [],
  };
}

const ALL = ['claude-code', 'cowork', 'codex', 'opencode'] as const;

describe('dashboard math', () => {
  it('adds days across month ends', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('builds inclusive ranges ending today', () => {
    expect(rangeBounds('7d', '2026-12-04', '2026-01-01')).toEqual({ start: '2026-11-28', end: '2026-12-04', days: 7 });
    expect(rangeBounds('all', '2026-12-04', '2026-11-30')).toEqual({ start: '2026-11-30', end: '2026-12-04', days: 5 });
    expect(rangeBounds('ytd', '2026-12-04', '2025-01-01').start).toBe('2026-01-01');
  });

  it('filters by range and selected tools', () => {
    const r = report([fact({ d: '2026-11-01' }), fact({ d: '2026-12-01' }), fact({ d: '2026-12-02', s: 'codex' })]);
    const bounds = rangeBounds('7d', '2026-12-04', '2026-11-01');
    expect(filterFacts(r.facts, bounds, ['claude-code'])).toHaveLength(1);
    expect(filterFacts(r.facts, bounds, [...ALL])).toHaveLength(2);
  });

  it('prorates each plan over the days it covered, from its first use', () => {
    const r = report([fact({ d: '2026-11-05' }), fact({ d: '2026-12-01', s: 'codex' })]);
    const bounds = rangeBounds('all', '2026-12-04', '2026-11-05');
    const cost = planCost(r, bounds, [...ALL]);
    const claudeDays = 30;
    const codexDays = 4;
    expect(cost.items.map((i) => i.days)).toEqual([claudeDays, codexDays]);
    expect(cost.total).toBeCloseTo((200 * claudeDays + 20 * codexDays) / 30.4375, 6);
  });

  it('leaves out plans whose tools are filtered out or unused', () => {
    const r = report([fact({ d: '2026-11-05' })]);
    const bounds = rangeBounds('all', '2026-12-04', '2026-11-05');
    expect(planCost(r, bounds, ['codex']).items).toHaveLength(0);
    expect(planCost(r, bounds, [...ALL]).items.map((i) => i.provider)).toEqual(['anthropic']);
  });

  it('splits totals by how requests were paid', () => {
    const t = totals([fact({ c: 10 }), fact({ b: 'api', c: 3, real: 3 }), fact({ b: 'free', c: 0 })]);
    expect(t).toMatchObject({ cost: 13, covered: 10, apiSpend: 3, requests: 3, tokens: 12 });
  });

  it('fills empty days and accumulates API cost against plan cost', () => {
    const r = report([fact({ d: '2026-12-02', c: 5 }), fact({ d: '2026-12-04', c: 7, s: 'codex' })]);
    const bounds = { start: '2026-12-02', end: '2026-12-04', days: 3 };
    const rows = daily(r.facts, bounds, [...ALL]);
    expect(rows.map((row) => row.total)).toEqual([5, 0, 7]);
    expect(rows[0]?.['claude-code']).toBe(5);
    const cum = cumulative(rows, r, bounds, [...ALL]);
    expect(cum.map((c) => c.api)).toEqual([5, 5, 12]);
    expect(cum[2]?.plan).toBeCloseTo((200 * 3 + 20 * 1) / 30.4375, 6);
  });
});

describe('token mix', () => {
  it('adds tokens and cost per token class', () => {
    const mix = tokenMix([fact({ i: 2, o: 3, cr: 10, cw: 1, k: [0.1, 0.5, 0.2, 0.05] }), fact({ i: 1, o: 1, cr: 5, cw: 0, k: [0.1, 0.1, 0.1, 0] })]);
    expect(mix.tokens).toEqual([3, 4, 15, 1]);
    expect(mix.cost[1]).toBeCloseTo(0.6, 12);
  });
});

describe('masked project names', () => {
  const name = (n: number): string => `Project ${n}`;

  it('numbers projects by all-time cost, most expensive first', () => {
    const facts = [fact({ p: 0, c: 1 }), fact({ p: 1, c: 5 }), fact({ p: 2, c: 3 }), fact({ p: 0, c: 1 })];
    expect(maskedProjects(facts, 3, name)).toEqual(['Project 3', 'Project 1', 'Project 2']);
  });

  it('gives projects without usage the numbers after the used ones, never a duplicate', () => {
    const names = maskedProjects([fact({ p: 2, c: 4 })], 4, name);
    expect(names[2]).toBe('Project 1');
    expect(new Set(names).size).toBe(4);
  });
});
