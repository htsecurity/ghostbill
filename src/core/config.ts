import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

const CONFIG_FILE = 'config.json';
const MAX_MONTHLY_USD = 100_000;

const planSchema = z.object({
  active: z.boolean(),
  name: z.string().trim().min(1).max(40),
  monthlyUsd: z.number().finite().min(0).max(MAX_MONTHLY_USD).nullable(),
});

export const configSchema = z.object({
  plans: z
    .object({
      anthropic: planSchema.optional(),
      openai: planSchema.optional(),
    })
    .strict()
    .default({}),
});

export type Config = z.infer<typeof configSchema>;

const EMPTY: Config = { plans: {} };

export async function loadConfig(dir: string): Promise<Config> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(join(dir, CONFIG_FILE), 'utf8'));
  } catch {
    return EMPTY;
  }
  const parsed = configSchema.safeParse(raw);
  if (!parsed.success) {
    console.warn(`ghostbill: ignoring invalid ${join(dir, CONFIG_FILE)}`);
    return EMPTY;
  }
  return parsed.data;
}

export async function saveConfig(dir: string, config: Config): Promise<void> {
  await mkdir(dir, { recursive: true });
  const tmp = join(dir, `${CONFIG_FILE}.tmp`);
  await writeFile(tmp, `${JSON.stringify(config, null, 2)}\n`);
  await rename(tmp, join(dir, CONFIG_FILE));
}
