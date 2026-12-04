import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { PricingInfo } from '../report-types.ts';
import { buildPriceTable, type PriceTable } from './price.ts';
import snapshot from './snapshot.json' with { type: 'json' };

const PRICES_URL = 'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json';
const CACHE_FILE = 'prices.json';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 6000;

const cachedSchema = z.object({ fetchedAt: z.string(), models: z.record(z.string(), z.unknown()) });
const remoteSchema = z.record(z.string(), z.unknown());

export interface LoadedPricing {
  table: PriceTable;
  origin: PricingInfo['origin'];
  fetchedAt: string | null;
}

interface LoadOptions {
  cacheDir: string;
  offline: boolean;
  fetchImpl?: typeof fetch;
  now?: number;
}

async function readCache(path: string): Promise<z.infer<typeof cachedSchema> | null> {
  try {
    const parsed = cachedSchema.safeParse(JSON.parse(await readFile(path, 'utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function fetchRemote(fetchImpl: typeof fetch): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetchImpl(PRICES_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) return null;
    const parsed = remoteSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function writeCache(dir: string, fetchedAt: string, models: Record<string, unknown>): Promise<void> {
  try {
    await mkdir(dir, { recursive: true });
    const tmp = join(dir, `${CACHE_FILE}.tmp`);
    await writeFile(tmp, JSON.stringify({ fetchedAt, models }));
    await rename(tmp, join(dir, CACHE_FILE));
  } catch (error) {
    console.warn(`ghostbill: could not cache prices (${error instanceof Error ? error.message : String(error)})`);
  }
}

/**
 * Prices come from LiteLLM's public list: a fresh local copy if one exists, otherwise a download
 * (skipped with --offline), otherwise a stale copy, otherwise the snapshot bundled with this release.
 */
export async function loadPricing({ cacheDir, offline, fetchImpl = fetch, now = Date.now() }: LoadOptions): Promise<LoadedPricing> {
  const cachePath = join(cacheDir, CACHE_FILE);
  const cached = await readCache(cachePath);
  if (cached !== null && now - Date.parse(cached.fetchedAt) < MAX_AGE_MS) {
    return { table: buildPriceTable(cached.models), origin: 'cache', fetchedAt: cached.fetchedAt };
  }
  if (!offline) {
    const remote = await fetchRemote(fetchImpl);
    if (remote !== null) {
      const fetchedAt = new Date(now).toISOString();
      await writeCache(cacheDir, fetchedAt, remote);
      return { table: buildPriceTable(remote), origin: 'live', fetchedAt };
    }
  }
  if (cached !== null) return { table: buildPriceTable(cached.models), origin: 'cache', fetchedAt: cached.fetchedAt };
  return { table: buildPriceTable(snapshot.models), origin: 'snapshot', fetchedAt: snapshot.fetchedAt };
}
