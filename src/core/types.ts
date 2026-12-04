import type { Billing, Provider, SourceId } from './report-types.ts';

/**
 * One billed model request, normalized across tools.
 * Token fields are disjoint: `input` excludes cached tokens, `output` includes reasoning.
 */
export interface UsageEvent {
  /** Globally unique per billed request; used to drop duplicates across lines and files. */
  key: string;
  source: SourceId;
  /** Epoch milliseconds. */
  ts: number;
  model: string;
  sessionId: string;
  project: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  /** Informational only: already counted inside `output`. */
  reasoning: number;
  webSearches: number;
  fast: boolean;
  /** Cost the tool itself recorded (real spend, e.g. OpenRouter via OpenCode). */
  recordedCost: number | null;
  /** Set when the source knows per request how it was paid; otherwise the source default applies. */
  billing?: Billing;
  planProvider?: Provider | null;
}

/** Per-file state a stateful parser needs to resume from a byte offset. */
export interface ParserState {
  model?: string;
  cwd?: string;
  sessionId?: string;
  planType?: string;
  lastTotal?: string;
  hasRecords?: boolean;
}

export interface ParseResult {
  events: UsageEvent[];
  state: ParserState;
}

export interface LineParser {
  /** Cheap byte-level prefilter so most lines are never decoded or parsed. */
  wants(line: Buffer): boolean;
  onLine(line: string, lineNo: number): void;
  result(): ParseResult;
}

export interface FileJob {
  source: SourceId;
  path: string;
  offset: number;
  state: ParserState;
}
