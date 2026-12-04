import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Runs the published bundle (dist/cli.js) against a fake home with synthetic logs.
 * Catches problems only the bundler introduces, such as builtin imports it rewrites.
 * Skipped until `pnpm build` has run; CI builds first.
 */
const CLI = join(import.meta.dirname, '..', 'dist', 'cli.js');

let home: string;

beforeAll(async () => {
  home = await mkdtemp(join(os.tmpdir(), 'ghostbill-bundle-'));
  const claudeDir = join(home, '.claude', 'projects', 'app');
  await mkdir(claudeDir, { recursive: true });
  await writeFile(
    join(claudeDir, 'S.jsonl'),
    `${JSON.stringify({
      type: 'assistant',
      timestamp: '2026-11-01T10:00:00.000Z',
      sessionId: 'S',
      cwd: '/w/app',
      requestId: 'req_1',
      message: { id: 'msg_1', model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 300 } },
    })}\n`,
  );

  const dataDir = join(home, '.local', 'share', 'opencode');
  await mkdir(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'opencode.db'));
  db.exec('create table session_v2 (id text primary key, directory text)');
  db.exec('create table session_message (id text primary key, session_id text, type text, data text)');
  db.prepare('insert into session_v2 values (?, ?)').run('s1', '/w/site');
  const message = {
    time: { created: Date.parse('2026-11-02T10:00:00Z') },
    model: { id: 'google/gemini-4-hydrogen', providerID: 'openrouter' },
    tokens: { input: 100, output: 10, reasoning: 0, cache: { read: 0, write: 0 } },
    cost: 0.002,
  };
  db.prepare('insert into session_message values (?, ?, ?, ?)').run('m1', 's1', 'assistant', JSON.stringify(message));
  db.close();
});

afterAll(async () => {
  await rm(home, { recursive: true, force: true });
});

describe.skipIf(!existsSync(CLI))('built CLI', () => {
  it('reads Claude Code logs and the OpenCode database', () => {
    const env = { PATH: process.env.PATH, HOME: home, USERPROFILE: home, GHOSTBILL_CACHE_DIR: join(home, 'cache'), GHOSTBILL_CONFIG_DIR: join(home, 'config') };
    const out = JSON.parse(execFileSync(process.execPath, [CLI, '--json', '--offline'], { env, encoding: 'utf8' })) as {
      sources: Record<string, { requests: number; cost: number }>;
    };
    expect(out.sources['claude-code']?.requests).toBe(1);
    expect(out.sources.opencode).toMatchObject({ requests: 1, cost: 0.002 });
  });
});
