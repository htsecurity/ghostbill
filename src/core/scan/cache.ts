import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SourceId } from '../report-types.ts';
import type { ParserState, UsageEvent } from '../types.ts';
import { isObject } from '../sources/util.ts';

/** Bump when a parser changes what it extracts, so stale caches are rebuilt. */
export const PARSER_VERSION = 1;
const CACHE_FILE = `scan-v${PARSER_VERSION}.json`;

/** Positional tuple to keep the cache small: hundreds of thousands of rows for heavy users. */
type CompactEvent = [
  key: string,
  ts: number,
  model: string,
  sessionId: string,
  project: string,
  input: number,
  output: number,
  cacheRead: number,
  cacheWrite5m: number,
  cacheWrite1h: number,
  reasoning: number,
  webSearches: number,
  fast: 0 | 1,
];

interface StoredFile {
  source: SourceId;
  size: number;
  mtimeMs: number;
  offset: number;
  state: ParserState;
  events: CompactEvent[];
}

export interface CachedFile {
  source: SourceId;
  size: number;
  mtimeMs: number;
  offset: number;
  state: ParserState;
  events: UsageEvent[];
}

export type ScanCache = Map<string, CachedFile>;

function pack(e: UsageEvent): CompactEvent {
  return [e.key, e.ts, e.model, e.sessionId, e.project, e.input, e.output, e.cacheRead, e.cacheWrite5m, e.cacheWrite1h, e.reasoning, e.webSearches, e.fast ? 1 : 0];
}

function unpack(source: SourceId, c: CompactEvent): UsageEvent {
  const [key, ts, model, sessionId, project, input, output, cacheRead, cacheWrite5m, cacheWrite1h, reasoning, webSearches, fast] = c;
  return { key, source, ts, model, sessionId, project, input, output, cacheRead, cacheWrite5m, cacheWrite1h, reasoning, webSearches, fast: fast === 1, recordedCost: null };
}

function isStoredFile(value: unknown): value is StoredFile {
  return isObject(value) && typeof value.source === 'string' && typeof value.offset === 'number' && Array.isArray(value.events);
}

export async function loadScanCache(dir: string): Promise<ScanCache> {
  const cache: ScanCache = new Map();
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(join(dir, CACHE_FILE), 'utf8'));
  } catch {
    return cache;
  }
  if (!isObject(raw) || !isObject(raw.files)) return cache;
  for (const [path, stored] of Object.entries(raw.files)) {
    if (!isStoredFile(stored)) continue;
    cache.set(path, {
      source: stored.source,
      size: stored.size,
      mtimeMs: stored.mtimeMs,
      offset: stored.offset,
      state: stored.state,
      events: stored.events.map((c) => unpack(stored.source, c)),
    });
  }
  return cache;
}

export async function saveScanCache(dir: string, cache: ScanCache): Promise<void> {
  const files: Record<string, StoredFile> = {};
  for (const [path, f] of cache) {
    files[path] = { source: f.source, size: f.size, mtimeMs: f.mtimeMs, offset: f.offset, state: f.state, events: f.events.map(pack) };
  }
  await mkdir(dir, { recursive: true });
  const tmp = join(dir, `${CACHE_FILE}.tmp`);
  await writeFile(tmp, JSON.stringify({ version: PARSER_VERSION, files }));
  await rename(tmp, join(dir, CACHE_FILE));
}
