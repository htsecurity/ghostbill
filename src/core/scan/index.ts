import type { SourceId } from '../report-types.ts';
import { readOpenCodeDb, readOpenCodeLegacy } from '../sources/opencode.ts';
import { upsertEvent } from '../sources/util.ts';
import type { UsageEvent } from '../types.ts';
import { loadScanCache, saveScanCache, type CachedFile, type ScanCache } from './cache.ts';
import { discoverFiles, existingPaths, type DiscoveredFile, type SourceRoots } from './discover.ts';
import { runPool, type PoolTask, type TaskOutcome } from './pool.ts';

/** A file untouched for this long is finished, so a trailing line without a newline is complete. */
const SETTLED_MS = 2 * 60 * 1000;

export interface ScanProgress {
  filesDone: number;
  filesTotal: number;
  bytesDone: number;
  bytesTotal: number;
}

export interface SourceScan {
  id: SourceId;
  found: boolean;
  files: number;
  events: number;
  duplicates: number;
  error: string | null;
}

export interface ScanOutput {
  events: UsageEvent[];
  sources: SourceScan[];
  /** ChatGPT plan reported in the most recent Codex session, e.g. "plus". */
  codexPlanType: string | null;
}

export interface ScanOptions {
  roots: SourceRoots;
  cacheDir: string;
  fresh: boolean;
  onProgress?: (progress: ScanProgress) => void;
  now?: number;
}

interface Planned {
  task: PoolTask;
  base: UsageEvent[];
}

const SOURCE_ORDER: SourceId[] = ['claude-code', 'cowork', 'codex', 'opencode'];

function planFile(f: DiscoveredFile, cached: CachedFile | undefined, now: number): Planned | CachedFile {
  const final = now - f.mtimeMs > SETTLED_MS;
  const unchanged = cached !== undefined && cached.source === f.source && cached.size === f.size && cached.mtimeMs === f.mtimeMs;
  if (unchanged && cached.offset >= f.size) return cached;
  if (unchanged && !final) return cached;
  const resumable = cached !== undefined && cached.source === f.source && f.size >= cached.size && cached.offset <= f.size;
  const offset = resumable ? cached.offset : 0;
  return {
    task: { job: { source: f.source, path: f.path, offset, state: resumable ? cached.state : {} }, final, size: f.size - offset },
    base: resumable ? cached.events : [],
  };
}

function mergeFileEvents(base: UsageEvent[], fresh: UsageEvent[]): UsageEvent[] {
  if (base.length === 0) return fresh;
  const map = new Map<string, UsageEvent>();
  for (const e of base) map.set(e.key, e);
  for (const e of fresh) upsertEvent(map, e);
  return [...map.values()];
}

function emptyStatus(id: SourceId): SourceScan {
  return { id, found: false, files: 0, events: 0, duplicates: 0, error: null };
}

async function scanOpenCode(roots: SourceRoots, status: SourceScan): Promise<UsageEvent[]> {
  const events: UsageEvent[] = [];
  const dbs = await existingPaths(roots.opencodeDb);
  const legacy = await existingPaths(roots.opencodeLegacy);
  status.found = dbs.length + legacy.length > 0;
  status.files = dbs.length + legacy.length;
  for (const db of dbs) {
    try {
      events.push(...(await readOpenCodeDb(db)));
    } catch (error) {
      status.error = error instanceof Error ? error.message : String(error);
    }
  }
  for (const dir of legacy) {
    try {
      events.push(...(await readOpenCodeLegacy(dir)));
    } catch (error) {
      status.error = error instanceof Error ? error.message : String(error);
    }
  }
  return events;
}

/**
 * Finds every transcript, parses only what changed since the last run (byte-offset resume for
 * append-only logs), then drops requests that were logged more than once across all files.
 */
export async function scan({ roots, cacheDir, fresh, onProgress, now = Date.now() }: ScanOptions): Promise<ScanOutput> {
  const statuses = new Map<SourceId, SourceScan>(SOURCE_ORDER.map((id) => [id, emptyStatus(id)]));
  const files = await discoverFiles(roots);
  const cache: ScanCache = fresh ? new Map() : await loadScanCache(cacheDir);
  const next: ScanCache = new Map();
  const planned: Planned[] = [];

  for (const f of files) {
    const status = statuses.get(f.source);
    if (status !== undefined) {
      status.found = true;
      status.files += 1;
    }
    const decision = planFile(f, cache.get(f.path), now);
    if ('task' in decision) planned.push(decision);
    else next.set(f.path, decision);
  }

  const progress: ScanProgress = {
    filesDone: files.length - planned.length,
    filesTotal: files.length,
    bytesDone: 0,
    bytesTotal: planned.reduce((sum, p) => sum + p.task.size, 0),
  };
  onProgress?.({ ...progress });

  const byTask = new Map(planned.map((p) => [p.task, p]));
  const sizes = new Map(files.map((f) => [f.path, f]));
  await runPool(
    planned.map((p) => p.task),
    (outcome: TaskOutcome) => {
      const { job } = outcome.task;
      const file = sizes.get(job.path);
      progress.filesDone += 1;
      progress.bytesDone += outcome.task.size;
      onProgress?.({ ...progress });
      if ('error' in outcome) {
        const status = statuses.get(job.source);
        if (status !== undefined) status.error ??= `${job.path}: ${outcome.error}`;
        const previous = cache.get(job.path);
        if (previous !== undefined) next.set(job.path, previous);
        return;
      }
      if (file === undefined) return;
      next.set(job.path, {
        source: job.source,
        size: file.size,
        mtimeMs: file.mtimeMs,
        offset: outcome.result.offset,
        state: outcome.result.state,
        events: mergeFileEvents(byTask.get(outcome.task)?.base ?? [], outcome.result.events),
      });
    },
  );

  if (planned.length > 0 || next.size !== cache.size) {
    try {
      await saveScanCache(cacheDir, next);
    } catch (error) {
      console.warn(`ghostbill: could not save scan cache (${error instanceof Error ? error.message : String(error)})`);
    }
  }

  const unique = new Map<string, UsageEvent>();
  for (const entry of next.values()) {
    for (const e of entry.events) {
      if (upsertEvent(unique, e)) {
        const status = statuses.get(e.source);
        if (status !== undefined) status.duplicates += 1;
      }
    }
  }

  const openCodeStatus = statuses.get('opencode') ?? emptyStatus('opencode');
  for (const e of await scanOpenCode(roots, openCodeStatus)) upsertEvent(unique, e);

  const events = [...unique.values()];
  for (const e of events) {
    const status = statuses.get(e.source);
    if (status !== undefined) status.events += 1;
  }

  const latestCodex = [...next.entries()]
    .filter(([, f]) => f.source === 'codex' && f.state.planType !== undefined)
    .sort(([, a], [, b]) => b.mtimeMs - a.mtimeMs)[0];

  return { events, sources: SOURCE_ORDER.map((id) => statuses.get(id) ?? emptyStatus(id)), codexPlanType: latestCodex?.[1].state.planType ?? null };
}
