import { appendFile, mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SourceRoots } from '../src/core/scan/discover.ts';
import { scan } from '../src/core/scan/index.ts';

const line = (id: string, output = 10, cwd = '/w/app') =>
  `${JSON.stringify({
    type: 'assistant',
    timestamp: '2026-11-01T10:00:00.000Z',
    sessionId: 'S',
    cwd,
    requestId: `req_${id}`,
    message: { id: `msg_${id}`, model: 'claude-opus-5-5', usage: { input_tokens: 1, output_tokens: output, cache_read_input_tokens: 100 } },
  })}\n`;

let root: string;
let roots: SourceRoots;
let cacheDir: string;
const OLD = new Date('2026-01-01T00:00:00Z');

beforeEach(async () => {
  root = await mkdtemp(join(os.tmpdir(), 'ghostbill-test-'));
  roots = {
    claude: [join(root, 'claude', 'projects')],
    cowork: [join(root, 'cowork')],
    codex: [join(root, 'codex', 'sessions')],
    opencodeDb: [join(root, 'none.db')],
    opencodeLegacy: [join(root, 'none')],
  };
  cacheDir = join(root, 'cache');
  await mkdir(join(root, 'claude', 'projects', 'p1', 'S', 'subagents'), { recursive: true });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('scan', () => {
  it('drops requests logged in several files and counts them as duplicates', async () => {
    const dir = join(root, 'claude', 'projects', 'p1');
    await writeFile(join(dir, 'S.jsonl'), line('a') + line('b') + line('a'));
    await writeFile(join(dir, 'resumed.jsonl'), line('a') + line('c'));
    const out = await scan({ roots, cacheDir, fresh: true });
    const claude = out.sources.find((s) => s.id === 'claude-code');
    expect(out.events.map((e) => e.key).sort()).toEqual(['msg_a:req_a', 'msg_b:req_b', 'msg_c:req_c']);
    expect(claude).toMatchObject({ found: true, files: 2, events: 3, duplicates: 1 });
  });

  it('only reads Cowork transcripts, not the audit log that repeats them', async () => {
    const session = join(root, 'cowork', 'org', 'ws', 'local_1');
    await mkdir(join(session, '.claude', 'projects', 'x'), { recursive: true });
    await writeFile(join(session, 'audit.jsonl'), line('z', 1));
    await writeFile(join(session, '.claude', 'projects', 'x', 't.jsonl'), line('z', 500));
    const out = await scan({ roots, cacheDir, fresh: true });
    expect(out.events).toHaveLength(1);
    expect(out.events[0]).toMatchObject({ source: 'cowork', output: 500, project: 'Claude Cowork' });
  });

  it('resumes appended files from the cached byte offset', async () => {
    const file = join(root, 'claude', 'projects', 'p1', 'S.jsonl');
    await writeFile(file, line('a'));
    const first = await scan({ roots, cacheDir, fresh: false });
    expect(first.events).toHaveLength(1);

    await appendFile(file, line('b'));
    const second = await scan({ roots, cacheDir, fresh: false });
    expect(second.events.map((e) => e.key).sort()).toEqual(['msg_a:req_a', 'msg_b:req_b']);
  });

  it('waits for a half-written last line until the file settles', async () => {
    const file = join(root, 'claude', 'projects', 'p1', 'S.jsonl');
    await writeFile(file, line('a') + line('b').trimEnd());
    const live = await scan({ roots, cacheDir, fresh: false });
    expect(live.events).toHaveLength(1);

    await utimes(file, OLD, OLD);
    const settled = await scan({ roots, cacheDir, fresh: false });
    expect(settled.events).toHaveLength(2);
  });

  it('reports missing tools as not found instead of failing', async () => {
    const out = await scan({ roots, cacheDir, fresh: true });
    expect(out.sources.find((s) => s.id === 'codex')).toMatchObject({ found: false, files: 0, error: null });
    expect(out.sources.find((s) => s.id === 'opencode')).toMatchObject({ found: false });
  });

  it('remembers the ChatGPT plan reported by Codex', async () => {
    const dir = join(root, 'codex', 'sessions', '2026', '12', '01');
    await mkdir(dir, { recursive: true });
    const tc = JSON.stringify({
      timestamp: '2026-12-01T10:00:00Z',
      type: 'event_msg',
      payload: { type: 'token_count', info: { total_token_usage: { total_tokens: 5 }, last_token_usage: { input_tokens: 5 } }, rate_limits: { plan_type: 'plus' } },
    });
    await writeFile(join(dir, 'rollout-1.jsonl'), `${tc}\n`);
    const out = await scan({ roots, cacheDir, fresh: true });
    expect(out.codexPlanType).toBe('plus');
  });
});
