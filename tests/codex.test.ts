import { describe, expect, it } from 'vitest';
import { createCodexParser } from '../src/core/sources/codex.ts';
import type { ParserState } from '../src/core/types.ts';

const T = '2026-12-03T11:52:21.224Z';

const sessionMeta = JSON.stringify({ timestamp: T, type: 'session_meta', payload: { id: 'sess-9', cwd: '/home/dev/api' } });
const turnContext = (model: string) => JSON.stringify({ timestamp: T, type: 'turn_context', payload: { model, cwd: '/home/dev/api' } });

function usage(input: number, cached: number, output: number, reasoning = 0) {
  return { input_tokens: input, cached_input_tokens: cached, cache_write_input_tokens: 0, output_tokens: output, reasoning_output_tokens: reasoning, total_tokens: input + output };
}

const record = (responseId: string, u: ReturnType<typeof usage>) =>
  JSON.stringify({ timestamp: T, type: 'token_usage_record', payload: { response_id: responseId, usage: u } });

const tokenCount = (total: ReturnType<typeof usage>, last: ReturnType<typeof usage>, plan = 'plus') =>
  JSON.stringify({
    timestamp: T,
    type: 'event_msg',
    payload: { type: 'token_count', info: { total_token_usage: total, last_token_usage: last }, rate_limits: { plan_type: plan } },
  });

function parse(lines: string[], state: ParserState = {}) {
  const parser = createCodexParser({ file: '/x/rollout.jsonl', state });
  lines.forEach((line, i) => {
    if (parser.wants(Buffer.from(line))) parser.onLine(line, i);
  });
  return parser.result();
}

describe('codex parser', () => {
  it('counts per-response records and splits cached input out of input', () => {
    const { events, state } = parse([sessionMeta, turnContext('gpt-6.2-sol'), record('r1', usage(25203, 14976, 134, 30))]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      key: 'codex:r1',
      source: 'codex',
      model: 'gpt-6.2-sol',
      sessionId: 'sess-9',
      project: '/home/dev/api',
      input: 25203 - 14976,
      cacheRead: 14976,
      output: 134,
      reasoning: 30,
    });
    expect(state).toMatchObject({ model: 'gpt-6.2-sol', cwd: '/home/dev/api', sessionId: 'sess-9', hasRecords: true });
  });

  it('prefers records over cumulative token_count events when both exist', () => {
    const a = usage(100, 50, 10);
    const compaction = usage(450000, 0, 4000);
    const { events } = parse([
      sessionMeta,
      turnContext('gpt-6.2-sol'),
      record('r1', a),
      tokenCount(a, a),
      record('r2', compaction),
    ]);
    expect(events.map((e) => e.key)).toEqual(['codex:r1', 'codex:r2']);
  });

  it('falls back to token_count deltas and skips repeated totals', () => {
    const first = usage(100, 40, 10);
    const second = usage(80, 70, 5);
    const total1 = first;
    const total2 = usage(180, 110, 15);
    const { events, state } = parse([
      sessionMeta,
      turnContext('gpt-6.1-sol'),
      tokenCount(total1, first),
      tokenCount(total1, first),
      tokenCount(total2, second, 'pro'),
    ]);
    expect(events).toHaveLength(2);
    expect(events.reduce((s, e) => s + e.input + e.cacheRead, 0)).toBe(180);
    expect(events.reduce((s, e) => s + e.output, 0)).toBe(15);
    expect(state.planType).toBe('pro');
  });

  it('resumes with the model and session from saved state', () => {
    const { events } = parse([record('r7', usage(10, 0, 1))], { model: 'gpt-6.2-sol', cwd: '/w', sessionId: 's' });
    expect(events[0]).toMatchObject({ model: 'gpt-6.2-sol', project: '/w', sessionId: 's' });
  });

  it('ignores token_count events once a file is known to carry records', () => {
    const a = usage(100, 50, 10);
    const { events } = parse([tokenCount(a, a)], { model: 'm', hasRecords: true });
    expect(events).toHaveLength(0);
  });
});
