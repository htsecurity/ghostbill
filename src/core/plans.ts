import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { PlanSetting, Provider } from './report-types.ts';
import { obj, str } from './sources/util.ts';

/**
 * Monthly list prices (USD, billed monthly), checked 2026-12-04 on claude.com/pricing and OpenAI's Codex
 * pricing page. Users can edit them in the dashboard; nothing here is sent anywhere.
 */
const ANTHROPIC_PRICES: Record<string, number> = { pro: 20, max: 100, 'max 5x': 100, 'max 20x': 200, ultra: 200 };
const OPENAI_PLANS: Record<string, { name: string; monthlyUsd: number | null }> = {
  free: { name: 'Free', monthlyUsd: 0 },
  go: { name: 'Go', monthlyUsd: null },
  plus: { name: 'Plus', monthlyUsd: 20 },
  pro: { name: 'Pro', monthlyUsd: 200 },
  team: { name: 'Business', monthlyUsd: null },
  business: { name: 'Business', monthlyUsd: null },
  enterprise: { name: 'Enterprise', monthlyUsd: null },
  edu: { name: 'Edu', monthlyUsd: null },
};

function inactive(provider: Provider): PlanSetting {
  return { provider, active: false, name: 'API', monthlyUsd: null, detected: false };
}

function titleCase(value: string): string {
  return value.replace(/(^|[\s_-])(\w)/g, (_m: string, sep: string, ch: string) => `${sep === '_' ? ' ' : sep}${ch.toUpperCase()}`);
}

/** Reads only plan fields from Claude Code's `~/.claude.json`; account identity never leaves this function. */
export function detectAnthropicPlan(claudeJson: unknown): PlanSetting {
  const account = obj(obj(claudeJson).oauthAccount);
  const display = str(account.planDisplayName);
  const orgType = str(account.organizationType) ?? '';
  const tier = `${str(account.userRateLimitTier) ?? ''} ${str(account.organizationRateLimitTier) ?? ''}`;

  let name = display;
  if (name === undefined && orgType === 'claude_max') name = tier.includes('20x') ? 'Max 20x' : 'Max';
  if (name === undefined && orgType === 'claude_pro') name = 'Pro';
  if (name === undefined && orgType.length > 0) name = titleCase(orgType.replace(/^claude_/, ''));
  if (name === undefined) return inactive('anthropic');
  return { provider: 'anthropic', active: true, name, monthlyUsd: ANTHROPIC_PRICES[name.toLowerCase()] ?? null, detected: true };
}

/** `plan_type` as reported by Codex in its rate-limit events. */
export function detectOpenAiPlan(planType: string | null): PlanSetting {
  if (planType === null) return inactive('openai');
  const known = OPENAI_PLANS[planType.toLowerCase()];
  const name = known?.name ?? titleCase(planType);
  return { provider: 'openai', active: true, name, monthlyUsd: known?.monthlyUsd ?? null, detected: true };
}

export async function readClaudeJson(home: string, env: Record<string, string | undefined>): Promise<unknown> {
  const dirs = (env.CLAUDE_CONFIG_DIR ?? '').split(',').map((d) => d.trim()).filter((d) => d.length > 0);
  const candidates = [...dirs.map((d) => join(d, '.claude.json')), join(home, '.claude.json')];
  for (const path of candidates) {
    try {
      return JSON.parse(await readFile(path, 'utf8')) as unknown;
    } catch {
      // Try the next location.
    }
  }
  return null;
}

export interface SavedPlan {
  active: boolean;
  name: string;
  monthlyUsd: number | null;
}

export type SavedPlans = Partial<Record<Provider, SavedPlan>>;

export function resolvePlans(detected: PlanSetting[], saved: SavedPlans): PlanSetting[] {
  return detected.map((plan) => {
    const override = saved[plan.provider];
    return override === undefined ? plan : { provider: plan.provider, ...override, detected: false };
  });
}
