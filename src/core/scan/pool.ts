import os from 'node:os';
import { Worker } from 'node:worker_threads';
import type { FileJob } from '../types.ts';
import { parseFile, type FileParseResult } from './file-parser.ts';

export interface PoolTask {
  job: FileJob;
  final: boolean;
  size: number;
}

export type TaskOutcome = { task: PoolTask; result: FileParseResult } | { task: PoolTask; error: string };

interface WorkerReply {
  id: number;
  result?: FileParseResult;
  error?: string;
}

const MAX_WORKERS = 8;
/** Below this much work, thread start-up costs more than it saves. */
const IN_PROCESS_BYTES = 64 * 1024 * 1024;

function workerUrl(): URL {
  // Bundled build: dist/cli.js next to dist/worker.js. Source run (Node strips types): worker.ts next to this file.
  return import.meta.url.endsWith('.ts') ? new URL('./worker.ts', import.meta.url) : new URL('./worker.js', import.meta.url);
}

async function runInProcess(tasks: PoolTask[], onDone: (o: TaskOutcome) => void): Promise<void> {
  for (const task of tasks) {
    try {
      onDone({ task, result: await parseFile(task.job, task.final) });
    } catch (error) {
      onDone({ task, error: error instanceof Error ? error.message : String(error) });
    }
  }
}

async function runInWorkers(tasks: PoolTask[], count: number, onDone: (o: TaskOutcome) => void): Promise<void> {
  // Largest files first so one huge transcript does not finish last on a single thread.
  const queue = [...tasks].sort((a, b) => b.size - a.size);
  const workers: Worker[] = [];
  let nextId = 0;
  let failed = false;

  const startWorker = (): Promise<void> =>
    new Promise((resolve, reject) => {
      const worker = new Worker(workerUrl());
      workers.push(worker);
      const inFlight = new Map<number, PoolTask>();
      const dispatch = (): void => {
        const task = failed ? undefined : queue.shift();
        if (task === undefined) {
          void worker.terminate().then(() => resolve());
          return;
        }
        const id = nextId++;
        inFlight.set(id, task);
        worker.postMessage({ id, job: task.job, final: task.final });
      };
      worker.on('message', (reply: WorkerReply) => {
        const task = inFlight.get(reply.id);
        inFlight.delete(reply.id);
        if (task !== undefined && !failed) {
          onDone(reply.result !== undefined ? { task, result: reply.result } : { task, error: reply.error ?? 'unknown worker error' });
        }
        dispatch();
      });
      worker.on('error', (error) => {
        failed = true;
        reject(error);
      });
      dispatch();
    });

  try {
    await Promise.all(Array.from({ length: count }, startWorker));
  } catch (error) {
    await Promise.all(workers.map((w) => w.terminate()));
    throw error;
  }
}

/** Parses files on a small thread pool; reports each file as soon as it is done. */
export async function runPool(tasks: PoolTask[], onDone: (o: TaskOutcome) => void): Promise<void> {
  const totalBytes = tasks.reduce((sum, t) => sum + t.size, 0);
  const count = Math.min(MAX_WORKERS, Math.max(1, os.availableParallelism() - 1), tasks.length);
  if (count <= 1 || totalBytes < IN_PROCESS_BYTES) {
    await runInProcess(tasks, onDone);
    return;
  }
  const finished = new Set<PoolTask>();
  const track = (o: TaskOutcome): void => {
    finished.add(o.task);
    onDone(o);
  };
  try {
    await runInWorkers(tasks, count, track);
  } catch (error) {
    // Worker threads unavailable (unusual runtimes): finish whatever is left on the main thread.
    console.warn(`ghostbill: worker threads failed (${error instanceof Error ? error.message : String(error)}), scanning in-process`);
    await runInProcess(
      tasks.filter((t) => !finished.has(t)),
      track,
    );
  }
}
