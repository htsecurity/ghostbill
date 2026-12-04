import type { Bill, Totals } from '../lib/derive.ts';
import { compact, money, multiplier as fmtMultiplier } from '../lib/format.ts';
import { useI18n } from '../lib/i18n.tsx';
import { useCountUp } from '../lib/motion.ts';

interface HeroProps {
  bill: Bill;
  totals: Totals;
  days: number;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 border-l border-line pl-4 first:border-l-0 first:pl-0">
      <dt className="text-sm text-ink-3">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tracking-tight text-ink">{value}</dd>
    </div>
  );
}

export function Hero({ bill, totals, days }: HeroProps) {
  const { t, locale } = useI18n();
  const shown = useCountUp(bill.apiPrice, 1600, 250);
  const cacheSaved = Math.max(0, totals.noCacheCost - totals.cost);

  let verdict: string;
  if (bill.verdict === 'empty') verdict = t('hero.empty');
  else if (bill.verdict === 'no-plan') verdict = t('hero.noPlan');
  else if (bill.verdict === 'overpaid') verdict = t('hero.cheaper', { diff: money(bill.planTotal - totals.covered, locale) });
  else verdict = t('hero.multiplier', { x: fmtMultiplier(bill.multiplier ?? 0, locale) });

  return (
    <div className="flex min-w-0 flex-col justify-center py-4 lg:py-10">
      <p className="max-w-[30ch] text-balance text-xl leading-snug text-ink-2 sm:text-2xl">{t('hero.lead')}</p>
      <p
        className="mt-3 break-words font-bold leading-[0.9] tracking-[-0.035em] text-ink"
        style={{ fontSize: 'clamp(3.25rem, 2rem + 6.5vw, 8.5rem)', fontStretch: '80%' }}
        aria-live="polite"
      >
        <span className="sr-only">{money(bill.apiPrice, locale)}</span>
        <span aria-hidden="true">{money(shown, locale, bill.apiPrice < 100)}</span>
      </p>
      <div className="mt-6 max-w-[52ch] space-y-1 text-lg leading-relaxed text-ink-2">
        {bill.verdict !== 'empty' && bill.verdict !== 'no-plan' && <p>{t('hero.paid', { paid: money(bill.paid, locale) })}</p>}
        <p className="text-ink">{verdict}</p>
      </div>
      <dl className="mt-10 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
        <Stat label={t('stat.tokens')} value={compact(totals.tokens, locale)} />
        <Stat label={t('stat.requests')} value={compact(totals.requests, locale)} />
        <Stat label={t('stat.perDay')} value={money(days > 0 ? bill.apiPrice / days : 0, locale)} />
        <Stat label={t('stat.cache')} value={money(cacheSaved, locale)} />
      </dl>
    </div>
  );
}
