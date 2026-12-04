import type { UsageEvent } from '../types.ts';

export type JsonObject = Record<string, unknown>;

export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function obj(value: unknown): JsonObject {
  return isObject(value) ? value : {};
}

/** Non-negative finite number or 0. Logs are untrusted input. */
export function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

export function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function parseJson(line: string): JsonObject | null {
  try {
    const value: unknown = JSON.parse(line);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

export function parseTime(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * The same request can be logged several times (streamed content blocks, resumed or forked sessions).
 * Counts only grow while a response streams, so the merged record keeps the largest value of each field.
 */
export function mergeEvents(a: UsageEvent, b: UsageEvent): UsageEvent {
  return {
    ...a,
    ts: Math.min(a.ts, b.ts),
    input: Math.max(a.input, b.input),
    output: Math.max(a.output, b.output),
    cacheRead: Math.max(a.cacheRead, b.cacheRead),
    cacheWrite5m: Math.max(a.cacheWrite5m, b.cacheWrite5m),
    cacheWrite1h: Math.max(a.cacheWrite1h, b.cacheWrite1h),
    reasoning: Math.max(a.reasoning, b.reasoning),
    webSearches: Math.max(a.webSearches, b.webSearches),
    fast: a.fast || b.fast,
    recordedCost: a.recordedCost === null && b.recordedCost === null ? null : Math.max(a.recordedCost ?? 0, b.recordedCost ?? 0),
  };
}

/** Insert-or-merge into a keyed map, preserving first-seen order. */
export function upsertEvent(map: Map<string, UsageEvent>, event: UsageEvent): boolean {
  const prev = map.get(event.key);
  if (prev === undefined) {
    map.set(event.key, event);
    return false;
  }
  map.set(event.key, mergeEvents(prev, event));
  return true;
}

export function totalTokens(e: Pick<UsageEvent, 'input' | 'output' | 'cacheRead' | 'cacheWrite5m' | 'cacheWrite1h'>): number {
  return e.input + e.output + e.cacheRead + e.cacheWrite5m + e.cacheWrite1h;
}
