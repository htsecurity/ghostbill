import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Provider } from '../report-types.ts';
import type { UsageEvent } from '../types.ts';
import { num, obj, parseJson, parseTime, str, type JsonObject } from './util.ts';

/**
 * OpenCode stores assistant messages with their own token split and the cost it charged:
 * `tokens.output` excludes reasoning (verified by reproducing recorded OpenRouter costs), `tokens.input`
 * excludes cache reads. Current versions keep them in SQLite (`opencode.db`); older ones in JSON files.
 */

interface OpenCodeRow {
  id: string;
  sessionId: string;
  directory: string;
  data: JsonObject;
}

const SUBSCRIPTION_PROVIDERS: Record<string, Provider> = { anthropic: 'anthropic', openai: 'openai' };

export function openCodeEvent(row: OpenCodeRow): UsageEvent | null {
  const { data } = row;
  const tokens = data.tokens;
  if (tokens === undefined) return null;
  const t = obj(tokens);
  const cache = obj(t.cache);
  const modelInfo = obj(data.model);
  const model = str(modelInfo.id) ?? str(data.modelID) ?? 'unknown';
  const provider = str(modelInfo.providerID) ?? str(data.providerID) ?? 'unknown';
  const time = obj(data.time);
  const ts = parseTime(time.created) ?? parseTime(time.completed);
  if (ts === null) return null;
  const reasoning = num(t.reasoning);
  const cost = num(data.cost);
  const planProvider = SUBSCRIPTION_PROVIDERS[provider] ?? null;
  const billing = cost > 0 ? 'api' : planProvider !== null ? 'plan' : 'free';

  return {
    key: `opencode:${row.id}`,
    source: 'opencode',
    ts,
    model,
    sessionId: row.sessionId,
    project: row.directory,
    input: num(t.input),
    output: num(t.output) + reasoning,
    cacheRead: num(cache.read),
    cacheWrite5m: num(cache.write),
    cacheWrite1h: 0,
    reasoning,
    webSearches: 0,
    fast: false,
    recordedCost: cost,
    billing,
    planProvider: billing === 'plan' ? planProvider : null,
  };
}

interface SqliteStatement {
  all(): unknown[];
}
interface SqliteDatabase {
  prepare(sql: string): SqliteStatement;
  close(): void;
}
interface SqliteModule {
  DatabaseSync: new (path: string, options?: { readOnly?: boolean }) => SqliteDatabase;
}

const MESSAGES_SQL = `
  select m.id as id, m.session_id as sessionId, coalesce(s.directory, '') as directory, m.data as data
  from session_message m left join session_v2 s on s.id = m.session_id
  where m.type = 'assistant'`;

/** Reads the SQLite store read-only. Throws with a readable message when node:sqlite is unavailable. */
export async function readOpenCodeDb(dbPath: string): Promise<UsageEvent[]> {
  // getBuiltinModule instead of import(): bundlers rewrite 'node:sqlite' to a bare 'sqlite' package that does not exist.
  let sqlite: SqliteModule | undefined;
  try {
    sqlite = process.getBuiltinModule('node:sqlite') as unknown as SqliteModule | undefined;
  } catch {
    sqlite = undefined;
  }
  if (sqlite === undefined) throw new Error('node:sqlite is not available in this Node version (needs Node 22.13+)');
  const db = new sqlite.DatabaseSync(dbPath, { readOnly: true });
  try {
    const rows = db.prepare(MESSAGES_SQL).all();
    const events: UsageEvent[] = [];
    for (const raw of rows) {
      const row = obj(raw);
      const data = typeof row.data === 'string' ? parseJson(row.data) : null;
      const id = str(row.id);
      if (data === null || id === undefined) continue;
      const event = openCodeEvent({ id, sessionId: str(row.sessionId) ?? 'unknown', directory: str(row.directory) ?? 'unknown', data });
      if (event !== null) events.push(event);
    }
    return events;
  } finally {
    db.close();
  }
}

/** Legacy layout: storage/message/<sessionID>/<messageID>.json */
export async function readOpenCodeLegacy(messageDir: string): Promise<UsageEvent[]> {
  const events: UsageEvent[] = [];
  const sessions = await readdir(messageDir, { withFileTypes: true });
  for (const session of sessions) {
    if (!session.isDirectory()) continue;
    const dir = join(messageDir, session.name);
    for (const file of await readdir(dir)) {
      if (!file.endsWith('.json')) continue;
      const data = parseJson(await readFile(join(dir, file), 'utf8'));
      if (data === null || data.role !== 'assistant') continue;
      const path = obj(data.path);
      const event = openCodeEvent({
        id: str(data.id) ?? file.replace(/\.json$/, ''),
        sessionId: str(data.sessionID) ?? session.name,
        directory: str(path.cwd) ?? str(path.root) ?? 'unknown',
        data,
      });
      if (event !== null) events.push(event);
    }
  }
  return events;
}
