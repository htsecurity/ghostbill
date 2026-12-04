import { readdir, stat } from 'node:fs/promises';
import { join, sep } from 'node:path';
import type { SourceId } from '../report-types.ts';

export interface SourceRoots {
  claude: string[];
  cowork: string[];
  codex: string[];
  opencodeDb: string[];
  opencodeLegacy: string[];
}

export interface DiscoveredFile {
  source: Exclude<SourceId, 'opencode'>;
  path: string;
  size: number;
  mtimeMs: number;
}

type Env = Record<string, string | undefined>;

function splitList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Where each tool keeps its logs, honoring the tools' own environment overrides. */
export function defaultRoots(env: Env, home: string, platform: NodeJS.Platform): SourceRoots {
  const xdgConfig = env.XDG_CONFIG_HOME ?? join(home, '.config');
  const xdgData = env.XDG_DATA_HOME ?? join(home, '.local', 'share');
  const claudeDirs = splitList(env.CLAUDE_CONFIG_DIR);
  const claudeBases = claudeDirs.length > 0 ? claudeDirs : [join(home, '.claude'), join(xdgConfig, 'claude')];
  const codexHome = env.CODEX_HOME ?? join(home, '.codex');
  const appData =
    platform === 'darwin'
      ? join(home, 'Library', 'Application Support')
      : platform === 'win32'
        ? (env.APPDATA ?? join(home, 'AppData', 'Roaming'))
        : xdgConfig;

  return {
    claude: claudeBases.map((base) => join(base, 'projects')),
    cowork: [join(appData, 'Claude', 'local-agent-mode-sessions')],
    codex: [join(codexHome, 'sessions'), join(codexHome, 'archived_sessions')],
    opencodeDb: [join(xdgData, 'opencode', 'opencode.db')],
    opencodeLegacy: [join(xdgData, 'opencode', 'storage', 'message')],
  };
}

async function* walkJsonl(dir: string): AsyncGenerator<string> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    // Symlinked directories are skipped on purpose: no loops, no scanning outside the tool's folder.
    if (entry.isDirectory()) yield* walkJsonl(path);
    else if (entry.isFile() && entry.name.endsWith('.jsonl')) yield path;
  }
}

/** Cowork keeps a Claude Code transcript per session under `.claude/projects`; `audit.jsonl` repeats it with partial counts. */
const COWORK_TRANSCRIPT = `${sep}.claude${sep}projects${sep}`;

function accepts(source: DiscoveredFile['source'], path: string): boolean {
  return source !== 'cowork' || path.includes(COWORK_TRANSCRIPT);
}

export async function discoverFiles(roots: SourceRoots): Promise<DiscoveredFile[]> {
  const plan: Array<[DiscoveredFile['source'], string[]]> = [
    ['claude-code', roots.claude],
    ['cowork', roots.cowork],
    ['codex', roots.codex],
  ];
  const seen = new Set<string>();
  const files: DiscoveredFile[] = [];
  for (const [source, dirs] of plan) {
    for (const dir of dirs) {
      for await (const path of walkJsonl(dir)) {
        if (seen.has(path) || !accepts(source, path)) continue;
        seen.add(path);
        try {
          const info = await stat(path);
          files.push({ source, path, size: info.size, mtimeMs: info.mtimeMs });
        } catch {
          // Deleted between readdir and stat: nothing to count.
        }
      }
    }
  }
  return files;
}

export async function existingPaths(paths: string[]): Promise<string[]> {
  const found: string[] = [];
  for (const path of paths) {
    try {
      await stat(path);
      found.push(path);
    } catch {
      // Not installed.
    }
  }
  return found;
}
