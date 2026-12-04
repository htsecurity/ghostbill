import { describe, expect, it } from 'vitest';
import { createClaudeParser } from '../src/core/sources/claude.ts';

interface LineOpts {
  id?: string;
  requestId?: string;
  model?: string;
  output?: number;
  usage?: Record<string, unknown>;
  type?: string;
}

function assistantLine(opts: LineOpts = {}): string {
  const usage = opts.usage ?? {
    input_tokens: 10,
    cache_creation_input_tokens: 300,
    cache_read_input_tokens: 2000,
    output_tokens: opts.output ?? 50,
    output_tokens_details: { thinking_tokens: 20 },
    server_tool_use: { web_search_requests: 1, web_fetch_requests: 0 },
    cache_creation: { ephemeral_5m_input_tokens: 100, ephemeral_1h_input_tokens: 200 },
    iterations: [{ input_tokens: 10, output_tokens: opts.output ?? 50, cache_read_input_tokens: 2000 }],
    speed: 'standard',
  };
  return JSON.stringify({
    type: opts.type ?? 'assistant',
    timestamp: '2026-11-04T15:17:21.999Z',
    sessionId: 'sess-1',
    cwd: '/home/dev/my-app',
    requestId: opts.requestId ?? 'req_1',
    message: { id: opts.id ?? 'msg_1', model: opts.model ?? 'claude-opus-5-5', role: 'assistant', usage },
  });
}

function parse(lines: string[], source: 'claude-code' | 'cowork' = 'claude-code') {
  const parser = createClaudeParser({ source, file: '/x/sess-1.jsonl', state: {} });
  lines.forEach((line, i) => {
    if (parser.wants(Buffer.from(line))) parser.onLine(line, i);
  });
  return parser.result();
}

describe('claude parser', () => {
  it('normalizes one assistant record into a usage event', () => {
    const { events } = parse([assistantLine()]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      key: 'msg_1:req_1',
      source: 'claude-code',
      model: 'claude-opus-5-5',
      sessionId: 'sess-1',
      project: '/home/dev/my-app',
      input: 10,
      output: 50,
      cacheRead: 2000,
      cacheWrite5m: 100,
      cacheWrite1h: 200,
      reasoning: 20,
      webSearches: 1,
      fast: false,
      recordedCost: null,
      ts: Date.parse('2026-11-04T15:17:21.999Z'),
    });
  });

  it('merges repeated records of the same request, keeping the final output count', () => {
    const { events } = parse([assistantLine({ output: 5 }), assistantLine({ output: 228 }), assistantLine({ output: 228 })]);
    expect(events).toHaveLength(1);
    expect(events[0]?.output).toBe(228);
    expect(events[0]?.input).toBe(10);
  });

  it('keeps distinct requests apart', () => {
    const { events } = parse([assistantLine({ id: 'a' }), assistantLine({ id: 'b' })]);
    expect(events.map((e) => e.key)).toEqual(['a:req_1', 'b:req_1']);
  });

  it('skips synthetic messages, other record types and broken JSON', () => {
    const user = JSON.stringify({ type: 'user', message: { role: 'user', content: 'mentions "usage" and "assistant"' } });
    const { events } = parse([assistantLine({ model: '<synthetic>' }), user, '{"type":"assistant","usage" broken', assistantLine({ id: 'ok' })]);
    expect(events.map((e) => e.key)).toEqual(['ok:req_1']);
  });

  it('treats cache writes without a 5m/1h split as 5-minute writes', () => {
    const { events } = parse([
      assistantLine({ usage: { input_tokens: 1, output_tokens: 2, cache_creation_input_tokens: 500, cache_read_input_tokens: 0 } }),
    ]);
    expect(events[0]).toMatchObject({ cacheWrite5m: 500, cacheWrite1h: 0, reasoning: 0, webSearches: 0 });
  });

  it('flags fast mode requests', () => {
    const { events } = parse([assistantLine({ usage: { input_tokens: 1, output_tokens: 2, speed: 'fast' } })]);
    expect(events[0]?.fast).toBe(true);
  });

  it('prefilters lines that cannot carry usage', () => {
    const parser = createClaudeParser({ source: 'claude-code', file: 'f', state: {} });
    expect(parser.wants(Buffer.from('{"type":"user","message":{}}'))).toBe(false);
    expect(parser.wants(Buffer.from(assistantLine()))).toBe(true);
  });

  it('labels Cowork sessions as one project', () => {
    const { events } = parse([assistantLine()], 'cowork');
    expect(events[0]).toMatchObject({ source: 'cowork', project: 'Claude Cowork' });
  });
});
