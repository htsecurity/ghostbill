import { join } from 'node:path';

type Env = Record<string, string | undefined>;

export function cacheDir(env: Env, home: string, platform: NodeJS.Platform): string {
  if (env.GHOSTBILL_CACHE_DIR !== undefined) return env.GHOSTBILL_CACHE_DIR;
  if (platform === 'win32') return join(env.LOCALAPPDATA ?? join(home, 'AppData', 'Local'), 'ghostbill', 'cache');
  return join(env.XDG_CACHE_HOME ?? join(home, '.cache'), 'ghostbill');
}

export function configDir(env: Env, home: string, platform: NodeJS.Platform): string {
  if (env.GHOSTBILL_CONFIG_DIR !== undefined) return env.GHOSTBILL_CONFIG_DIR;
  if (platform === 'win32') return join(env.APPDATA ?? join(home, 'AppData', 'Roaming'), 'ghostbill');
  return join(env.XDG_CONFIG_HOME ?? join(home, '.config'), 'ghostbill');
}
