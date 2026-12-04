import { describe, expect, it } from 'vitest';
import { detectAnthropicPlan, detectOpenAiPlan, resolvePlans } from '../src/core/plans.ts';

describe('plan detection', () => {
  it('reads the Claude plan name and tier from ~/.claude.json without touching personal fields', () => {
    const plan = detectAnthropicPlan({
      oauthAccount: { emailAddress: 'someone@example.com', organizationType: 'claude_max', organizationRateLimitTier: 'default_claude_max_20x', planDisplayName: 'Ultra' },
    });
    expect(plan).toEqual({ provider: 'anthropic', active: true, name: 'Ultra', monthlyUsd: 200, detected: true });
    expect(JSON.stringify(plan)).not.toContain('example.com');
  });

  it('falls back to the rate-limit tier when there is no display name', () => {
    expect(detectAnthropicPlan({ oauthAccount: { organizationType: 'claude_max', userRateLimitTier: 'default_claude_max_5x' } })).toMatchObject({
      name: 'Max',
      monthlyUsd: 100,
    });
    expect(detectAnthropicPlan({ oauthAccount: { organizationType: 'claude_pro' } })).toMatchObject({ name: 'Pro', monthlyUsd: 20 });
  });

  it('assumes per-token API billing when Claude Code is not logged in with a subscription', () => {
    expect(detectAnthropicPlan({})).toMatchObject({ active: false, detected: false });
    expect(detectAnthropicPlan(null)).toMatchObject({ active: false });
  });

  it('maps the Codex plan type to a ChatGPT plan', () => {
    expect(detectOpenAiPlan('plus')).toEqual({ provider: 'openai', active: true, name: 'Plus', monthlyUsd: 20, detected: true });
    expect(detectOpenAiPlan('enterprise')).toMatchObject({ active: true, name: 'Enterprise', monthlyUsd: null });
    expect(detectOpenAiPlan(null)).toMatchObject({ active: false });
  });

  it('lets saved settings override what was detected', () => {
    const plans = resolvePlans(
      [detectAnthropicPlan({ oauthAccount: { organizationType: 'claude_pro' } }), detectOpenAiPlan('plus')],
      { anthropic: { active: true, name: 'Max', monthlyUsd: 100 } },
    );
    expect(plans.find((p) => p.provider === 'anthropic')).toEqual({ provider: 'anthropic', active: true, name: 'Max', monthlyUsd: 100, detected: false });
    expect(plans.find((p) => p.provider === 'openai')).toMatchObject({ name: 'Plus', detected: true });
  });
});
