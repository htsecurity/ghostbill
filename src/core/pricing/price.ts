import type { UsageEvent } from '../types.ts';
import { isObject } from '../sources/util.ts';

/** USD per token for each token class. */
interface Rates {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
}

interface Tier extends Rates {
  /** Applies when the prompt (input + cache reads + cache writes) is larger than this many tokens. */
  above: number;
}

export interface ModelPrice extends Rates {
  tiers: Tier[];
}

export type PriceTable = Map<string, ModelPrice>;

/** Cost split by token class: input, output, cache reads, cache writes (searches go to output). */
export type CostParts = [input: number, output: number, cacheRead: number, cacheWrite: number];

export interface PricedEvent {
  cost: number;
  noCacheCost: number;
  parts: CostParts;
  priced: boolean;
}

/** Rough relative weights per token class, used only to split a recorded cost we cannot price. */
const SPLIT_WEIGHTS: CostParts = [1, 5, 0.1, 1.25];

function splitByWeight(e: UsageEvent, total: number): CostParts {
  const w: CostParts = [
    e.input * SPLIT_WEIGHTS[0],
    e.output * SPLIT_WEIGHTS[1],
    e.cacheRead * SPLIT_WEIGHTS[2],
    (e.cacheWrite5m + e.cacheWrite1h) * SPLIT_WEIGHTS[3],
  ];
  const sum = w[0] + w[1] + w[2] + w[3];
  if (sum === 0) return [0, total, 0, 0];
  return [(w[0] / sum) * total, (w[1] / sum) * total, (w[2] / sum) * total, (w[3] / sum) * total];
}

const ZERO: CostParts = [0, 0, 0, 0];

/** Anthropic server-side web search: $10 per 1,000 searches. */
const WEB_SEARCH_USD = 0.01;
/** Fast mode bills tokens at twice the standard rate (Claude Opus 5.5, Fable 5.2). */
const FAST_MULTIPLIER = 2;
const TIER_FIELD = /^input_cost_per_token_above_(\d+)k_tokens$/;

type RawPrices = Record<string, unknown>;

function rate(raw: Record<string, unknown>, field: string): number | undefined {
  const value = raw[field];
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function ratesFrom(raw: Record<string, unknown>, suffix: string, fallback?: Rates): Rates | null {
  const input = rate(raw, `input_cost_per_token${suffix}`) ?? fallback?.input;
  const output = rate(raw, `output_cost_per_token${suffix}`) ?? fallback?.output;
  if (input === undefined || output === undefined) return null;
  const cacheRead = rate(raw, `cache_read_input_token_cost${suffix}`) ?? fallback?.cacheRead ?? input;
  const cacheWrite5m = rate(raw, `cache_creation_input_token_cost${suffix}`) ?? fallback?.cacheWrite5m ?? input;
  const cacheWrite1h =
    rate(raw, `cache_creation_input_token_cost_above_1hr${suffix}`) ?? fallback?.cacheWrite1h ?? cacheWrite5m;
  return { input, output, cacheRead, cacheWrite5m, cacheWrite1h };
}

function modelPrice(raw: Record<string, unknown>): ModelPrice | null {
  const base = ratesFrom(raw, '');
  if (base === null) return null;
  const tiers: Tier[] = [];
  for (const field of Object.keys(raw)) {
    const match = TIER_FIELD.exec(field);
    if (match?.[1] === undefined) continue;
    const suffix = `_above_${match[1]}k_tokens`;
    const tierRates = ratesFrom(raw, suffix, base);
    if (tierRates !== null) tiers.push({ ...tierRates, above: Number(match[1]) * 1000 });
  }
  tiers.sort((a, b) => a.above - b.above);
  return { ...base, tiers };
}

/** Builds a lookup table from LiteLLM's `model_prices_and_context_window.json` shape. */
export function buildPriceTable(models: RawPrices): PriceTable {
  const table: PriceTable = new Map();
  for (const [name, raw] of Object.entries(models)) {
    if (!isObject(raw)) continue;
    const price = modelPrice(raw);
    if (price !== null) table.set(name.toLowerCase(), price);
  }
  return table;
}

/** Name variants to try, most specific first. */
function candidates(model: string): string[] {
  const m = model.toLowerCase().replace(/^~/, '').replace(/:(free|beta|thinking)$/, '');
  const undated = m.replace(/[-@]\d{8}$/, '');
  const last = m.includes('/') ? m.slice(m.lastIndexOf('/') + 1) : m;
  const lastUndated = last.replace(/[-@]\d{8}$/, '');
  return [m, `openrouter/${m}`, undated, last, lastUndated, lastUndated.replace(/\./g, '-')];
}

const lookupCache = new WeakMap<PriceTable, Map<string, ModelPrice | null>>();

export function lookupPrice(model: string, table: PriceTable): ModelPrice | null {
  let cache = lookupCache.get(table);
  if (cache === undefined) {
    cache = new Map();
    lookupCache.set(table, cache);
  }
  const hit = cache.get(model);
  if (hit !== undefined) return hit;
  const found = candidates(model).map((name) => table.get(name)).find((p) => p !== undefined) ?? null;
  cache.set(model, found);
  return found;
}

function ratesFor(price: ModelPrice, promptTokens: number): Rates {
  let rates: Rates = price;
  for (const tier of price.tiers) if (promptTokens > tier.above) rates = tier;
  return rates;
}

function scale(parts: CostParts, factor: number): CostParts {
  return [parts[0] * factor, parts[1] * factor, parts[2] * factor, parts[3] * factor];
}

export function priceEvent(e: UsageEvent, table: PriceTable): PricedEvent {
  const price = lookupPrice(e.model, table);
  if (e.recordedCost !== null && e.recordedCost > 0) {
    const estimate = price === null ? null : priceWith(e, price);
    const parts = estimate !== null && estimate.cost > 0 ? scale(estimate.parts, e.recordedCost / estimate.cost) : splitByWeight(e, e.recordedCost);
    return { cost: e.recordedCost, noCacheCost: e.recordedCost, parts, priced: true };
  }
  if (e.billing === 'free') return { cost: 0, noCacheCost: 0, parts: ZERO, priced: true };
  if (price === null) return { cost: 0, noCacheCost: 0, parts: ZERO, priced: false };
  return priceWith(e, price);
}

function priceWith(e: UsageEvent, price: ModelPrice): PricedEvent {
  const prompt = e.input + e.cacheRead + e.cacheWrite5m + e.cacheWrite1h;
  const r = ratesFor(price, prompt);
  const speed = e.fast ? FAST_MULTIPLIER : 1;
  const searches = e.webSearches * WEB_SEARCH_USD;
  const parts: CostParts = [
    e.input * r.input * speed,
    e.output * r.output * speed + searches,
    e.cacheRead * r.cacheRead * speed,
    (e.cacheWrite5m * r.cacheWrite5m + e.cacheWrite1h * r.cacheWrite1h) * speed,
  ];
  const noCache = prompt * r.input + e.output * r.output;
  return { cost: parts[0] + parts[1] + parts[2] + parts[3], noCacheCost: noCache * speed + searches, parts, priced: true };
}
