import { createReadStream } from 'node:fs';
import { createClaudeParser } from '../sources/claude.ts';
import { createCodexParser } from '../sources/codex.ts';
import type { FileJob, LineParser, ParserState, UsageEvent } from '../types.ts';

const NEWLINE = 0x0a;
const READ_CHUNK = 1 << 20;

export interface FileParseResult {
  events: UsageEvent[];
  state: ParserState;
  /** Byte offset just past the last line consumed; the next scan resumes here. */
  offset: number;
  bytesRead: number;
}

function parserFor(job: FileJob): LineParser {
  switch (job.source) {
    case 'claude-code':
    case 'cowork':
      return createClaudeParser({ source: job.source, file: job.path, state: job.state });
    case 'codex':
      return createCodexParser({ file: job.path, state: job.state });
    case 'opencode':
      throw new Error('OpenCode is read from its database, not line by line');
  }
}

/**
 * Streams a JSONL file from `job.offset`, handing complete lines to the source parser.
 * Lines are kept as bytes until the parser's prefilter accepts them, so multi-megabyte tool outputs are
 * never decoded. A trailing line without a newline is left for the next scan unless `final` says the
 * writer is done with the file.
 */
export async function parseFile(job: FileJob, final = false): Promise<FileParseResult> {
  const parser = parserFor(job);
  let pending: Buffer[] = [];
  let pendingStart = job.offset;
  let position = job.offset;
  let bytesRead = 0;

  const handle = (line: Buffer, start: number): void => {
    if (line.length > 0 && parser.wants(line)) parser.onLine(line.toString('utf8'), start);
  };

  const stream = createReadStream(job.path, { start: job.offset, highWaterMark: READ_CHUNK });
  for await (const raw of stream) {
    const chunk = raw as Buffer;
    bytesRead += chunk.length;
    let from = 0;
    let nl = chunk.indexOf(NEWLINE, from);
    while (nl !== -1) {
      const piece = chunk.subarray(from, nl);
      const line = pending.length > 0 ? Buffer.concat([...pending, piece]) : piece;
      handle(line, pendingStart);
      pending = [];
      pendingStart = position + nl + 1;
      from = nl + 1;
      nl = chunk.indexOf(NEWLINE, from);
    }
    if (from < chunk.length) pending.push(chunk.subarray(from));
    position += chunk.length;
  }

  let offset = pendingStart;
  if (final && pending.length > 0) {
    handle(Buffer.concat(pending), pendingStart);
    offset = position;
  }
  const { events, state } = parser.result();
  return { events, state, offset, bytesRead };
}
