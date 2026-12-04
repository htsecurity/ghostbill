import { describe, expect, it } from 'vitest';
import { buildPriceTable, priceEvent } from '../src/core/pricing/price.ts';
import type { UsageEvent } from '../src/core/types.ts';

const table = buildPriceTable({
  'claude-opus-5-5': {
    input_cost_per_token: 4e-6,
    output_cost_per_token: 2e-5,
    cache_read_input_token_cost: 2e-7,
    cache_creation_input_token_cost: 5e-6,
    cache_creation_input_token_cost_above_1hr: 8e-6,
  },
  'claude-haiku-5-5': {
    input_cost_per_token: 1e-7,
    output_cost_per_token: 5e-7,
    cache_read_input_token_cost: 1e-8,
    cache_creation_input_token_cost: 1.25e-7,
    cache_creation_input_token_cost_above_1hr: 2e-7,
    input_cost_per_token_above_100k_tokens: 5e-7,
    output_cost_per_token_above_100k_tokens: 2.5e-6,
    cache_read_input_token_cost_above_100k_tokens: 5e-8,
    cache_creation_input_token_cost_above_100k_tokens: 6.25e-7,
    cache_creation_input_token_cost_above_1hr_above_100k_tokens: 1e-6,
  },
  'claude-opus-4-7': { input_cost_per_token: 5e-6, output_cost_per_token: 2.5e-5 },
  'openrouter/google/gemini-4-hydrogen': { input_cost_per_token: 1e-6, output_cost_per_token: 1e-5 },
  'gpt-6.2-sol': { input_cost_per_token: 2e-6, output_cost_per_token: 1e-5, cache_read_input_token_cost: 1e-7 },
});

function event(over: Partial<UsageEvent>): UsageEvent {
  return {
    key: 'k',
    source: 'claude-code',
    ts: 0,
    model: 'claude-opus-5-5',
    sessionId: 's',
    project: 'p',
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite5m: 0,
    cacheWrite1h: 0,
    reasoning: 0,
    webSearches: 0,
    fast: false,
    recordedCost: null,
    ...over,
  };
}

describe('pricing', () => {
  it('prices every token class at its own rate, including 1-hour cache writes and web searches', () => {
    const e = event({ input: 10, output: 50, cacheRead: 2000, cacheWrite5m: 100, cacheWrite1h: 200, webSearches: 1 });
    const expected = 10 * 4e-6 + 50 * 2e-5 + 2000 * 2e-7 + 100 * 5e-6 + 200 * 8e-6 + 0.01;
    expect(priceEvent(e, table).cost).toBeCloseTo(expected, 12);
    const [input, output, cacheRead, cacheWrite] = priceEvent(e, table).parts;
    expect(input).toBeCloseTo(10 * 4e-6, 12);
    expect(output).toBeCloseTo(50 * 2e-5 + 0.01, 12);
    expect(cacheRead).toBeCloseTo(2000 * 2e-7, 12);
    expect(cacheWrite).toBeCloseTo(100 * 5e-6 + 200 * 8e-6, 12);
  });

  it('splits a recorded cost across token classes so the parts add up', () => {
    const e = event({ model: 'amazon/ergo-1.0', input: 1000, output: 100, recordedCost: 0.02 });
    const parts = priceEvent(e, table).parts;
    expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(0.02, 12);
  });

  it('reports what the same request would cost without prompt caching', () => {
    const e = event({ input: 10, output: 50, cacheRead: 2000, cacheWrite5m: 100, cacheWrite1h: 200 });
    expect(priceEvent(e, table).noCacheCost).toBeCloseTo((10 + 2000 + 100 + 200) * 4e-6 + 50 * 2e-5, 12);
  });

  it('switches to the long-context tier when the prompt passes the threshold', () => {
    const e = event({ model: 'claude-haiku-5-5', input: 1000, cacheRead: 150_000, output: 100 });
    expect(priceEvent(e, table).cost).toBeCloseTo(1000 * 5e-7 + 150_000 * 5e-8 + 100 * 2.5e-6, 12);
  });

  it('stays on the base tier below the threshold', () => {
    const e = event({ model: 'claude-haiku-5-5', input: 1000, cacheRead: 50_000, output: 100 });
    expect(priceEvent(e, table).cost).toBeCloseTo(1000 * 1e-7 + 50_000 * 1e-8 + 100 * 5e-7, 12);
  });

  it('doubles token cost in fast mode', () => {
    const base = priceEvent(event({ input: 1000, output: 1000 }), table).cost;
    expect(priceEvent(event({ input: 1000, output: 1000, fast: true }), table).cost).toBeCloseTo(base * 2, 12);
  });

  it('resolves dated, routed and prefixed model names', () => {
    expect(priceEvent(event({ model: 'claude-opus-4-7-20260416', input: 1 }), table).priced).toBe(true);
    expect(priceEvent(event({ model: 'google/gemini-4-hydrogen', input: 1 }), table).priced).toBe(true);
    expect(priceEvent(event({ model: 'anthropic/claude-opus-5-5', input: 1 }), table).priced).toBe(true);
  });

  it('falls back to input price for missing cache rates', () => {
    const e = event({ model: 'claude-opus-4-7', cacheRead: 100, cacheWrite5m: 100, cacheWrite1h: 100 });
    expect(priceEvent(e, table).cost).toBeCloseTo(100 * 5e-6 * 3, 12);
  });

  it('uses the cost the tool recorded when there is one', () => {
    const e = event({ model: 'amazon/ergo-1.0', input: 5000, recordedCost: 0.0123 });
    expect(priceEvent(e, table)).toMatchObject({ cost: 0.0123, priced: true });
  });

  it('marks unknown models as unpriced instead of free', () => {
    expect(priceEvent(event({ model: 'mystery-model', input: 100 }), table)).toMatchObject({ cost: 0, priced: false });
  });

  it('treats free models with zero recorded cost as priced at zero', () => {
    expect(priceEvent(event({ model: 'beam-free', input: 100, recordedCost: 0, billing: 'free' }), table)).toMatchObject({ cost: 0, priced: true });
  });
});
