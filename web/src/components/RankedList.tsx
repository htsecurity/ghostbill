import type { CSSProperties } from 'react';
import { ACCENT } from '../lib/colors.ts';
import type { Ranked } from '../lib/derive.ts';
import { compact, money } from '../lib/format.ts';
import { useI18n } from '../lib/i18n.tsx';
import { Panel } from './Panel.tsx';

interface RankedListProps {
  title: string;
  items: Ranked[];
  limit?: number;
  format?: (label: string) => string;
  className?: string;
}

export function RankedList({ title, items, limit = 7, format = (l) => l, className }: RankedListProps) {
  const { t, locale } = useI18n();
  const shown = items.slice(0, limit);
  const rest = items.slice(limit);
  const max = shown[0]?.cost ?? 0;

  return (
    <Panel title={title} className={className}>
      <ol className="space-y-3.5">
        {shown.map((item, i) => (
          <li key={item.key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-ink" title={item.label}>
                {format(item.label)}
              </span>
              <span className="tabular shrink-0 font-semibold text-ink">{money(item.cost, locale)}</span>
            </div>
            <div className="mt-1.5 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-[4px] bg-surface-2">
                <div
                  className="grow-bar h-full rounded-[4px]"
                  style={{ width: `${max > 0 ? Math.max(1, (item.cost / max) * 100) : 0}%`, backgroundColor: ACCENT, '--grow-delay': `${i * 60}ms` } as CSSProperties}
                />
              </div>
              <span className="tabular w-28 shrink-0 text-right text-xs text-ink-3">{compact(item.tokens, locale)} tok</span>
            </div>
          </li>
        ))}
      </ol>
      {rest.length > 0 && (
        <p className="mt-4 text-sm text-ink-3">
          {t('ranked.more', { n: rest.length })}: {money(rest.reduce((s, r) => s + r.cost, 0), locale)}
        </p>
      )}
    </Panel>
  );
}
