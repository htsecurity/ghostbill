import type { Report } from '../../../src/core/report-types.ts';
import { SOURCE_COLOR, SOURCE_NAME, SOURCE_ORDER } from '../lib/colors.ts';
import { integer } from '../lib/format.ts';
import { useI18n } from '../lib/i18n.tsx';
import { Panel } from './Panel.tsx';

export function SourcesPanel({ report, className }: { report: Report; className?: string }) {
  const { t, locale } = useI18n();
  const planName = (provider: string): string => report.plans.find((p) => p.provider === provider)?.name ?? provider;

  return (
    <Panel title={t('sources.title')} className={className}>
      <ul className="divide-y divide-line">
        {SOURCE_ORDER.map((id) => {
          const s = report.sources.find((x) => x.id === id);
          const found = s?.found === true;
          return (
            <li key={id} className="flex gap-3 py-3 first:pt-0">
              <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: found ? SOURCE_COLOR[id] : 'transparent', boxShadow: found ? undefined : `inset 0 0 0 1.5px ${SOURCE_COLOR[id]}` }} />
              <div className="min-w-0 text-sm">
                <p className="font-medium text-ink">{SOURCE_NAME[id]}</p>
                {s?.error != null ? (
                  <p className="text-critical">{t('sources.error', { msg: s.error })}</p>
                ) : found ? (
                  <>
                    <p className="text-ink-2">{t('sources.found', { files: integer(s.files, locale), events: integer(s.events, locale) })}</p>
                    {s.duplicates > 0 && <p className="text-ink-3">{t('sources.dupes', { n: integer(s.duplicates, locale) })}</p>}
                    {s.plan !== null && <p className="text-ink-3">{t('sources.plan', { plan: planName(s.plan) })}</p>}
                  </>
                ) : (
                  <p className="text-ink-3">{t('sources.missing')}</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-sm leading-relaxed text-ink-2">{t('sources.unmeasurable')}</p>
      {report.pricing.unpriced.length > 0 && (
        <p className="mt-3 text-sm text-ink-3">{t('unpriced.note', { list: report.pricing.unpriced.map((u) => u.model).join(', ') })}</p>
      )}
    </Panel>
  );
}
