import type { Fact, HourFact, PlanSetting, Provider, Report, SessionSummary, SourceId } from '../../../src/core/report-types.ts';

/** Average month length, so a plan's cost can be spread over any number of days. */
const DAYS_PER_MONTH = 30.4375;
const DAY_MS = 86_400_000;

export type RangeKey = '7d' | '30d' | '90d' | 'ytd' | 'all';

export interface Bounds {
  start: string;
  end: string;
  days: number;
}

const SOURCE_PROVIDER: Record<SourceId, Provider | null> = {
  'claude-code': 'anthropic',
  cowork: 'anthropic',
  codex: 'openai',
  opencode: null,
};

export function providerOf(f: Pick<Fact, 's' | 'm'>): Provider | null {
  const direct = SOURCE_PROVIDER[f.s];
  if (direct !== null) return direct;
  if (f.m.includes('claude')) return 'anthropic';
  if (f.m.includes('gpt')) return 'openai';
  return null;
}

function toUtc(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  return fromUtc(toUtc(day) + n * DAY_MS);
}

export function daysBetween(start: string, end: string): number {
  return Math.round((toUtc(end) - toUtc(start)) / DAY_MS) + 1;
}

export function localToday(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const RANGE_DAYS: Record<Exclude<RangeKey, 'ytd' | 'all'>, number> = { '7d': 7, '30d': 30, '90d': 90 };

export function rangeBounds(range: RangeKey, today: string, firstDay: string): Bounds {
  let start: string;
  if (range === 'all') start = firstDay < today ? firstDay : today;
  else if (range === 'ytd') start = `${today.slice(0, 4)}-01-01`;
  else start = addDays(today, -(RANGE_DAYS[range] - 1));
  return { start, end: today, days: daysBetween(start, today) };
}

export function filterFacts(facts: Fact[], bounds: Bounds, sources: readonly SourceId[]): Fact[] {
  const allowed = new Set(sources);
  return facts.filter((f) => f.d >= bounds.start && f.d <= bounds.end && allowed.has(f.s));
}

export interface Totals {
  requests: number;
  tokens: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  reasoning: number;
  /** API-equivalent cost of everything. */
  cost: number;
  /** Same requests without prompt caching. */
  noCacheCost: number;
  /** API-equivalent cost of requests a subscription paid for. */
  covered: number;
  /** Money actually spent per token. */
  apiSpend: number;
}

export function totals(facts: Fact[]): Totals {
  const t: Totals = { requests: 0, tokens: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, cost: 0, noCacheCost: 0, covered: 0, apiSpend: 0 };
  for (const f of facts) {
    t.requests += f.n;
    t.input += f.i;
    t.output += f.o;
    t.cacheRead += f.cr;
    t.cacheWrite += f.cw;
    t.reasoning += f.r;
    t.cost += f.c;
    t.noCacheCost += f.nc;
    if (f.b === 'plan') t.covered += f.c;
    if (f.b === 'api') t.apiSpend += f.real > 0 ? f.real : f.c;
  }
  t.tokens = t.input + t.output + t.cacheRead + t.cacheWrite;
  return t;
}

/** First day each subscription was used, across all time (a plan is paid from then on). */
function planStarts(facts: Fact[]): Map<Provider, string> {
  const starts = new Map<Provider, string>();
  for (const f of facts) {
    if (f.b !== 'plan') continue;
    const provider = providerOf(f);
    if (provider === null) continue;
    const prev = starts.get(provider);
    if (prev === undefined || f.d < prev) starts.set(provider, f.d);
  }
  return starts;
}

function selectedProviders(sources: readonly SourceId[]): Set<Provider> {
  const providers = new Set<Provider>();
  for (const s of sources) {
    const p = SOURCE_PROVIDER[s];
    if (p !== null) providers.add(p);
  }
  return providers;
}

export interface PlanCostItem {
  provider: Provider;
  name: string;
  monthlyUsd: number;
  days: number;
  cost: number;
}

export interface PlanCost {
  total: number;
  items: PlanCostItem[];
  /** Active plans the user still needs to price. */
  unpriced: PlanSetting[];
}

export function planCost(report: Report, bounds: Bounds, sources: readonly SourceId[]): PlanCost {
  const starts = planStarts(report.facts);
  const wanted = selectedProviders(sources);
  const items: PlanCostItem[] = [];
  const unpriced: PlanSetting[] = [];
  for (const plan of report.plans) {
    const first = starts.get(plan.provider);
    if (!plan.active || !wanted.has(plan.provider) || first === undefined) continue;
    if (plan.monthlyUsd === null) {
      unpriced.push(plan);
      continue;
    }
    const from = first > bounds.start ? first : bounds.start;
    const days = from > bounds.end ? 0 : daysBetween(from, bounds.end);
    items.push({ provider: plan.provider, name: plan.name, monthlyUsd: plan.monthlyUsd, days, cost: (plan.monthlyUsd * days) / DAYS_PER_MONTH });
  }
  return { total: items.reduce((s, i) => s + i.cost, 0), items, unpriced };
}

export type DailyRow = { d: string; total: number } & Partial<Record<SourceId, number>>;

export function daily(facts: Fact[], bounds: Bounds, sources: readonly SourceId[]): DailyRow[] {
  const byDay = new Map<string, DailyRow>();
  for (let i = 0; i < bounds.days; i++) {
    const d = addDays(bounds.start, i);
    const row: DailyRow = { d, total: 0 };
    for (const s of sources) row[s] = 0;
    byDay.set(d, row);
  }
  for (const f of filterFacts(facts, bounds, sources)) {
    const row = byDay.get(f.d);
    if (row === undefined) continue;
    row[f.s] = (row[f.s] ?? 0) + f.c;
    row.total += f.c;
  }
  return [...byDay.values()];
}

export interface CumulativeRow {
  d: string;
  api: number;
  plan: number;
}

export function cumulative(rows: DailyRow[], report: Report, bounds: Bounds, sources: readonly SourceId[]): CumulativeRow[] {
  const starts = planStarts(report.facts);
  const wanted = selectedProviders(sources);
  const perDay = report.plans
    .filter((p) => p.active && p.monthlyUsd !== null && wanted.has(p.provider) && starts.has(p.provider))
    .map((p) => ({ start: starts.get(p.provider) ?? bounds.start, daily: (p.monthlyUsd ?? 0) / DAYS_PER_MONTH }));
  let api = 0;
  let plan = 0;
  return rows.map((row) => {
    api += row.total;
    for (const p of perDay) if (row.d >= p.start) plan += p.daily;
    return { d: row.d, api, plan };
  });
}

export interface Ranked {
  key: string;
  label: string;
  cost: number;
  tokens: number;
  requests: number;
}

function rank(facts: Fact[], keyOf: (f: Fact) => string, labelOf: (key: string) => string): Ranked[] {
  const map = new Map<string, Ranked>();
  for (const f of facts) {
    const key = keyOf(f);
    const r = map.get(key) ?? { key, label: labelOf(key), cost: 0, tokens: 0, requests: 0 };
    r.cost += f.c;
    r.tokens += f.i + f.o + f.cr + f.cw;
    r.requests += f.n;
    map.set(key, r);
  }
  return [...map.values()].sort((a, b) => b.cost - a.cost || b.tokens - a.tokens);
}

export const byModel = (facts: Fact[]): Ranked[] => rank(facts, (f) => f.m, (k) => k);
export const byProject = (facts: Fact[], projects: string[]): Ranked[] => rank(facts, (f) => String(f.p), (k) => projects[Number(k)] ?? '?');
export const bySource = (facts: Fact[]): Ranked[] => rank(facts, (f) => f.s, (k) => k);

/**
 * Stand-in project names for screenshots. Numbered by all-time cost, so "Project 1"
 * stays the same project whatever period or tools are selected.
 */
export function maskedProjects(facts: Fact[], count: number, name: (n: number) => string): string[] {
  const ranked = rank(facts, (f) => String(f.p), (k) => k).map((r) => Number(r.key));
  const used = new Set(ranked);
  const order = [...ranked, ...Array.from({ length: count }, (_, i) => i).filter((i) => !used.has(i))];
  const position = new Map(order.map((index, pos) => [index, pos + 1]));
  return Array.from({ length: count }, (_, i) => name(position.get(i) ?? i + 1));
}

/** Cost per day for the calendar heatmap. */
export function dayCosts(facts: Fact[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const f of facts) map.set(f.d, (map.get(f.d) ?? 0) + f.c);
  return map;
}

export interface HourCell {
  weekday: number;
  hour: number;
  requests: number;
  cost: number;
}

/** Weekday (Monday = 0) by hour grid of activity. */
export function hourGrid(hours: HourFact[], bounds: Bounds, sources: readonly SourceId[]): HourCell[] {
  const allowed = new Set(sources);
  const cells: HourCell[] = [];
  for (let w = 0; w < 7; w++) for (let h = 0; h < 24; h++) cells.push({ weekday: w, hour: h, requests: 0, cost: 0 });
  for (const hf of hours) {
    if (hf.d < bounds.start || hf.d > bounds.end || !allowed.has(hf.s)) continue;
    const weekday = (new Date(toUtc(hf.d)).getUTCDay() + 6) % 7;
    const cell = cells[weekday * 24 + hf.h];
    if (cell === undefined) continue;
    cell.requests += hf.n;
    cell.cost += hf.c;
  }
  return cells;
}

export function topSessions(sessions: SessionSummary[], bounds: Bounds, sources: readonly SourceId[], limit: number): SessionSummary[] {
  const allowed = new Set(sources);
  const startMs = toUtc(bounds.start) - DAY_MS;
  const endMs = toUtc(bounds.end) + 2 * DAY_MS;
  return sessions.filter((s) => allowed.has(s.s) && s.end >= startMs && s.start <= endMs).slice(0, limit);
}

export interface TokenMixRow {
  tokens: [number, number, number, number];
  cost: [number, number, number, number];
}

/** Tokens and cost per token class: input, output, cache reads, cache writes. */
export function tokenMix(facts: Fact[]): TokenMixRow {
  const tokens: [number, number, number, number] = [0, 0, 0, 0];
  const cost: [number, number, number, number] = [0, 0, 0, 0];
  for (const f of facts) {
    tokens[0] += f.i;
    tokens[1] += f.o;
    tokens[2] += f.cr;
    tokens[3] += f.cw;
    cost[0] += f.k[0];
    cost[1] += f.k[1];
    cost[2] += f.k[2];
    cost[3] += f.k[3];
  }
  return { tokens, cost };
}

/** Cost per day over the last `days` days ending today, for the selected tools. */
export function calendarCosts(facts: Fact[], today: string, days: number, sources: readonly SourceId[]): Map<string, number> {
  const start = addDays(today, -(days - 1));
  return dayCosts(filterFacts(facts, { start, end: today, days }, sources));
}

export function firstDay(facts: Fact[]): string | null {
  let first: string | null = null;
  for (const f of facts) if (first === null || f.d < first) first = f.d;
  return first;
}

export interface Bill {
  /** Everything at API prices. */
  apiPrice: number;
  /** Prorated subscription cost for the period. */
  planTotal: number;
  /** Money actually spent per token. */
  apiSpend: number;
  paid: number;
  /** apiPrice - paid: positive when the subscriptions saved money. */
  savings: number;
  /** API price of plan-covered work divided by what the plans cost. */
  multiplier: number | null;
  verdict: 'covered' | 'overpaid' | 'no-plan' | 'empty';
}

export function bill(t: Totals, plans: PlanCost): Bill {
  const paid = plans.total + t.apiSpend;
  const savings = t.cost - paid;
  const multiplier = plans.total > 0 ? t.covered / plans.total : null;
  let verdict: Bill['verdict'] = 'covered';
  if (t.requests === 0) verdict = 'empty';
  else if (plans.total === 0) verdict = 'no-plan';
  else if (t.covered < plans.total) verdict = 'overpaid';
  return { apiPrice: t.cost, planTotal: plans.total, apiSpend: t.apiSpend, paid, savings, multiplier, verdict };
}
