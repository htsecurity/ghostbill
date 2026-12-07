import clsx from 'clsx';
import { Eye, EyeOff } from 'lucide-react';
import type { SourceId, SourceStatus } from '../../../src/core/report-types.ts';
import { SOURCE_COLOR, SOURCE_NAME, SOURCE_ORDER } from '../lib/colors.ts';
import type { RangeKey } from '../lib/derive.ts';
import { relativeTime } from '../lib/format.ts';
import { useI18n, type Lang } from '../lib/i18n.tsx';
import { Segmented } from './Panel.tsx';

interface TopBarProps {
  range: RangeKey;
  onRange: (range: RangeKey) => void;
  sources: SourceStatus[];
  hidden: SourceId[];
  onToggleSource: (id: SourceId) => void;
  updatedAt: number;
  refreshing: boolean;
  now: number;
  masked: boolean;
  onMasked: (masked: boolean) => void;
}

export function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
      <path d="M6 4h20v24l-3.33-2.5L19.33 28 16 25.5 12.67 28 9.33 25.5 6 28z" fill="var(--color-paper)" />
      <circle cx="12.5" cy="13" r="2" fill="var(--color-paper-ink)" />
      <circle cx="19.5" cy="13" r="2" fill="var(--color-paper-ink)" />
      <path d="M11 19h10" stroke="var(--color-accent)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const RANGES: readonly RangeKey[] = ['7d', '30d', '90d', 'ytd', 'all'];

export function TopBar({ range, onRange, sources, hidden, onToggleSource, updatedAt, refreshing, now, masked, onMasked }: TopBarProps) {
  const { t, lang, setLang, locale } = useI18n();
  const found = SOURCE_ORDER.filter((id) => sources.some((s) => s.id === id && s.found));

  return (
    <>
      <header className="flex items-center justify-between gap-4 pb-2 pt-5">
        <div className="flex min-w-0 items-center gap-3">
          <Logo />
          <div className="min-w-0">
            <p className="text-xl font-bold leading-none tracking-tight" style={{ fontStretch: '88%' }}>
              ghostbill
            </p>
            <p className="mt-1 text-sm text-balance text-ink-3">{t('tagline')}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          <p className="hidden items-center gap-2 text-sm text-ink-3 sm:flex" aria-live="polite">
            <span aria-hidden="true" className={clsx('size-2 rounded-full bg-good', !refreshing && 'live-dot')} />
            {refreshing ? t('live.refreshing') : t('live.updated', { ago: relativeTime(updatedAt, now, locale) })}
          </p>
          <button
            type="button"
            aria-pressed={masked}
            aria-label={t('privacy.toggle')}
            onClick={() => onMasked(!masked)}
            title={t('privacy.hint')}
            className={clsx(
              'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors sm:min-h-9 sm:min-w-9',
              masked ? 'border-accent/60 bg-accent/15 text-ink' : 'border-line text-ink-2 hover:bg-surface-2 hover:text-ink',
            )}
          >
            {masked ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
            <span className="sr-only md:not-sr-only">{t('privacy.toggle')}</span>
          </button>
          <Segmented label={t('language')} size="sm" value={lang} onChange={(l: Lang) => setLang(l)} options={[{ value: 'es', label: 'ES' }, { value: 'en', label: 'EN' }]} />
        </div>
      </header>

      <nav
        aria-label={t('range.label')}
        className="z-30 -mx-4 sm:sticky sm:top-0 flex flex-col gap-3 border-b border-line/70 bg-bg/85 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-10 lg:flex-row lg:items-center lg:justify-between lg:px-10"
      >
        <Segmented fill label={t('range.label')} value={range} onChange={onRange} options={RANGES.map((r) => ({ value: r, label: t(`range.${r}`) }))} />
        <div role="group" aria-label={t('tools.label')} className="flex flex-wrap gap-1.5">
          {found.map((id) => {
            const on = !hidden.includes(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => onToggleSource(id)}
                className={clsx(
                  'inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm transition-colors duration-200 sm:min-h-9',
                  on ? 'border-axis bg-surface-2 text-ink' : 'border-line text-ink-3 line-through decoration-ink-3/60 hover:text-ink-2',
                )}
              >
                <span aria-hidden="true" className="size-2.5 rounded-full transition-opacity" style={{ backgroundColor: SOURCE_COLOR[id], opacity: on ? 1 : 0.3 }} />
                {SOURCE_NAME[id]}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
