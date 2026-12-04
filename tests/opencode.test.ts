import { describe, expect, it } from 'vitest';
import { openCodeEvent } from '../src/core/sources/opencode.ts';

const message = (providerID: string, modelID: string, cost: number) => ({
  time: { created: 1796129826105, completed: 1796129830089 },
  model: { id: modelID, providerID },
  tokens: { input: 8969, output: 392, reasoning: 209, cache: { read: 448, write: 12 } },
  cost,
});

describe('opencode messages', () => {
  it('adds reasoning on top of output, matching how OpenCode bills it', () => {
    const e = openCodeEvent({ id: 'm1', sessionId: 's1', directory: '/home/dev/site', data: message('openrouter', 'google/gemini-4-hydrogen', 0.0203) });
    expect(e).toMatchObject({
      key: 'opencode:m1',
      source: 'opencode',
      model: 'google/gemini-4-hydrogen',
      project: '/home/dev/site',
      input: 8969,
      output: 392 + 209,
      reasoning: 209,
      cacheRead: 448,
      cacheWrite5m: 12,
      recordedCost: 0.0203,
      billing: 'api',
    });
  });

  it('marks zero-cost OpenCode Zen models as free', () => {
    const e = openCodeEvent({ id: 'm2', sessionId: 's1', directory: '/d', data: message('opencode', 'beam-free', 0) });
    expect(e?.billing).toBe('free');
  });

  it('attributes zero-cost Anthropic and OpenAI logins to their subscriptions', () => {
    expect(openCodeEvent({ id: 'a', sessionId: 's', directory: '/d', data: message('anthropic', 'claude-opus-5-5', 0) })).toMatchObject({
      billing: 'plan',
      planProvider: 'anthropic',
    });
    expect(openCodeEvent({ id: 'b', sessionId: 's', directory: '/d', data: message('openai', 'gpt-6.2-sol', 0) })).toMatchObject({
      billing: 'plan',
      planProvider: 'openai',
    });
  });

  it('supports the legacy flat message shape', () => {
    const e = openCodeEvent({
      id: 'old',
      sessionId: 's',
      directory: '/d',
      data: { role: 'assistant', modelID: 'deepseek-v4-flash', providerID: 'deepseek', cost: 0.01, time: { created: 1 }, tokens: { input: 1, output: 2, reasoning: 0, cache: { read: 0, write: 0 } } },
    });
    expect(e).toMatchObject({ model: 'deepseek-v4-flash', output: 2, recordedCost: 0.01 });
  });

  it('returns null for messages without token data', () => {
    expect(openCodeEvent({ id: 'x', sessionId: 's', directory: '/d', data: { time: { created: 1 } } })).toBeNull();
  });
});
