import type { SourceId } from '../report-types.ts';
import type { LineParser, ParserState, UsageEvent } from '../types.ts';
import { num, obj, parseJson, parseTime, str, upsertEvent } from './util.ts';

/**
 * Claude Code transcripts (also used by Claude Cowork sessions): one JSON record per line.
 * Assistant records carry `message.usage` with Anthropic semantics:
 * input_tokens excludes cache reads/writes; output_tokens includes thinking.
 * `usage.iterations` repeats the same numbers and must not be added again.
 */

const COWORK_PROJECT = 'Claude Cowork';
const SYNTHETIC_MODEL = '<synthetic>';

interface ClaudeParserOptions {
  source: Extract<SourceId, 'claude-code' | 'cowork'>;
  file: string;
  state: ParserState;
}

export function createClaudeParser({ source, file, state }: ClaudeParserOptions): LineParser {
  const events = new Map<string, UsageEvent>();
  let cwd = state.cwd;
  let sessionId = state.sessionId;

  return {
    wants: (line) => line.includes('"usage"') && line.includes('"assistant"'),

    onLine(line, lineNo) {
      const record = parseJson(line);
      if (record === null || record.type !== 'assistant') return;
      const message = obj(record.message);
      const usage = message.usage;
      if (usage === undefined) return;
      const model = str(message.model);
      if (model === undefined || model === SYNTHETIC_MODEL) return;
      const ts = parseTime(record.timestamp);
      if (ts === null) return;

      cwd = str(record.cwd) ?? cwd;
      sessionId = str(record.sessionId) ?? sessionId;
      const u = obj(usage);
      const split = obj(u.cache_creation);
      const hasSplit = 'ephemeral_5m_input_tokens' in split || 'ephemeral_1h_input_tokens' in split;
      const cacheWrite1h = hasSplit ? num(split.ephemeral_1h_input_tokens) : 0;
      const cacheWrite5m = hasSplit ? num(split.ephemeral_5m_input_tokens) : num(u.cache_creation_input_tokens);
      const messageId = str(message.id);
      const requestId = str(record.requestId);
      const key = messageId !== undefined ? `${messageId}:${requestId ?? ''}` : `${file}#${lineNo}`;

      upsertEvent(events, {
        key,
        source,
        ts,
        model,
        sessionId: sessionId ?? file,
        project: source === 'cowork' ? COWORK_PROJECT : (cwd ?? 'unknown'),
        input: num(u.input_tokens),
        output: num(u.output_tokens),
        cacheRead: num(u.cache_read_input_tokens),
        cacheWrite5m,
        cacheWrite1h,
        reasoning: num(obj(u.output_tokens_details).thinking_tokens),
        webSearches: num(obj(u.server_tool_use).web_search_requests),
        fast: u.speed === 'fast',
        recordedCost: null,
      });
    },

    result: () => ({ events: [...events.values()], state: { cwd, sessionId } }),
  };
}
