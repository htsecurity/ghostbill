import type { CSSProperties } from 'react';
import { TOKEN_COLOR, TOKEN_ORDER, type TokenClass } from '../lib/colors.ts';
import type { TokenMixRow, Totals } from '../lib/derive.ts';
import { compact, money, percent } from '../lib/format.ts';
import { useI18n, type MessageKey } from '../lib/i18n.tsx';
import { Panel } from './Panel.tsx';

const LABEL: Record<TokenClass, MessageKey> = { input: 'tok.input', output: 'tok.output', cacheRead: 'tok.cacheRead', cacheWrite: 'tok.cacheWrite' };

function SegmentBar({ label, values }: { label: string; values: readonly number[] }) {
  const { t, locale } = useI18n();
  const sum = values.reduce((a, b) => a + b, 0);
  return (
    <div>
      <p className="mb-2 text-sm text-ink-2">{label}</p>
      <div className="grow-bar flex h-7 w-full gap-[2px] overflow-hidden rounded-[4px]" role="img" aria-label={`${label}: ${TOKEN_ORDER.map((k, i) => `${t(LABEL[k])} ${percent(sum > 0 ? (values[i] ?? 0) / sum : 0, locale)}`).join(', ')}`}>
        {TOKEN_ORDER.map((k, i) => {
          const share = sum > 0 ? (values[i] ?? 0) / sum : 0;
          if (share <= 0) return null;
          return <div key={k} className="h-full min-w-[2px]" style={{ flexGrow: share, flexBasis: 0, backgroundColor: TOKEN_COLOR[k] }} title={`${t(LABEL[k])}: ${percent(share, locale)}`} />;
        })}
      </div>
    </div>
  );
}

export function TokenMix({ mix, totals, className }: { mix: TokenMixRow; totals: Totals; className?: string }) {
  const { t, locale } = useI18n();
  const tokenSum = mix.tokens.reduce((a, b) => a + b, 0);
  const costSum = mix.cost.reduce((a, b) => a + b, 0);
  const cacheTokenShare = tokenSum > 0 ? mix.tokens[2] / tokenSum : 0;
  const cacheCostShare = costSum > 0 ? mix.cost[2] / costSum : 0;
  const saved = Math.max(0, totals.noCacheCost - totals.cost);

  return (
    <Panel title={t('mix.title')} className={className}>
      <div className="space-y-4" style={{ '--grow-delay': '200ms' } as CSSProperties}>
        <SegmentBar label={t('mix.tokens')} values={mix.tokens} />
        <SegmentBar label={t('mix.cost')} values={mix.cost} />
      </div>
      <ul className="mt-5 space-y-2 text-sm">
        {TOKEN_ORDER.map((k, i) => (
          <li key={k} className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-x-3">
            <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ backgroundColor: TOKEN_COLOR[k] }} />
            <span className="text-ink-2">{t(LABEL[k])}</span>
            <span className="tabular text-right text-ink-2">{compact(mix.tokens[i] ?? 0, locale)}</span>
            <span className="tabular w-20 text-right font-medium text-ink">{money(mix.cost[i] ?? 0, locale)}</span>
          </li>
        ))}
      </ul>
      {tokenSum > 0 && (
        <div className="mt-5 space-y-2 border-t border-line pt-4 text-sm leading-relaxed text-ink-2">
          <p>
            {t('mix.insight', { tokens: percent(cacheTokenShare, locale), cost: percent(cacheCostShare, locale) })}{' '}
            {saved > 0 && t('mix.saved', { amount: money(saved, locale) })}
          </p>
          {totals.reasoning > 0 && <p className="text-ink-3">{t('mix.reasoning', { n: compact(totals.reasoning, locale) })}</p>}
        </div>
      )}
    </Panel>
  );
}
