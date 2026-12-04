import type { LineParser, ParserState, UsageEvent } from '../types.ts';
import { obj, num, parseJson, parseTime, str, upsertEvent, type JsonObject } from './util.ts';

/**
 * Codex rollout files (~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl).
 * OpenAI semantics: input_tokens includes cached tokens, output_tokens includes reasoning.
 *
 * Newer Codex writes one `token_usage_record` per model response (including compaction requests that the
 * cumulative counter leaves out). Older files only have `event_msg/token_count` with a running total; there
 * we count `last_token_usage` each time the total changes.
 */

const MARKERS = ['"token_usage_record"', '"token_count"', '"turn_context"', '"session_meta"'];

interface CodexParserOptions {
  file: string;
  state: ParserState;
}

export function createCodexParser({ file, state }: CodexParserOptions): LineParser {
  const records = new Map<string, UsageEvent>();
  const counted = new Map<string, UsageEvent>();
  let { model, cwd, sessionId, planType, lastTotal } = state;
  let hasRecords = state.hasRecords === true;

  function toEvent(key: string, ts: number, u: JsonObject): UsageEvent {
    const cached = num(u.cached_input_tokens);
    const cacheWrite = num(u.cache_write_input_tokens);
    return {
      key,
      source: 'codex',
      ts,
      model: model ?? 'unknown',
      sessionId: sessionId ?? file,
      project: cwd ?? 'unknown',
      input: Math.max(0, num(u.input_tokens) - cached - cacheWrite),
      output: num(u.output_tokens),
      cacheRead: cached,
      cacheWrite5m: cacheWrite,
      cacheWrite1h: 0,
      reasoning: num(u.reasoning_output_tokens),
      webSearches: 0,
      fast: false,
      recordedCost: null,
    };
  }

  function onTokenCount(payload: JsonObject, ts: number): void {
    planType = str(obj(payload.rate_limits).plan_type) ?? planType;
    if (hasRecords) return;
    const info = obj(payload.info);
    const total = obj(info.total_token_usage);
    const totalKey = JSON.stringify(total);
    if (Object.keys(total).length === 0 || totalKey === lastTotal) return;
    lastTotal = totalKey;
    const last = obj(info.last_token_usage);
    upsertEvent(counted, toEvent(`codex:${sessionId ?? file}:total:${num(total.total_tokens)}`, ts, last));
  }

  return {
    wants: (line) => MARKERS.some((m) => line.includes(m)),

    onLine(line, lineNo) {
      const record = parseJson(line);
      if (record === null) return;
      const payload = obj(record.payload);
      const ts = parseTime(record.timestamp);
      switch (record.type) {
        case 'session_meta':
          sessionId = str(payload.id) ?? str(payload.session_id) ?? sessionId;
          cwd = str(payload.cwd) ?? cwd;
          return;
        case 'turn_context':
          model = str(payload.model) ?? model;
          cwd = str(payload.cwd) ?? cwd;
          return;
        case 'token_usage_record': {
          if (ts === null) return;
          hasRecords = true;
          const id = str(payload.response_id) ?? `${file}#${lineNo}`;
          upsertEvent(records, toEvent(`codex:${id}`, ts, obj(payload.usage)));
          return;
        }
        case 'event_msg':
          if (payload.type === 'token_count' && ts !== null) onTokenCount(payload, ts);
          return;
        default:
          return;
      }
    },

    result: () => ({
      events: hasRecords ? [...records.values()] : [...counted.values()],
      state: { model, cwd, sessionId, planType, lastTotal, hasRecords },
    }),
  };
}
