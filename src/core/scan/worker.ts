import { parentPort } from 'node:worker_threads';
import type { FileJob } from '../types.ts';
import { parseFile } from './file-parser.ts';

interface WorkerRequest {
  id: number;
  job: FileJob;
  final: boolean;
}

if (parentPort === null) throw new Error('worker.ts must run as a worker thread');
const port = parentPort;

port.on('message', (request: WorkerRequest) => {
  parseFile(request.job, request.final).then(
    (result) => port.postMessage({ id: request.id, result }),
    (error: unknown) => port.postMessage({ id: request.id, error: error instanceof Error ? error.message : String(error) }),
  );
});
