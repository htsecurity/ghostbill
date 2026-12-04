import type { SessionSummary } from '../../../src/core/report-types.ts';
import { SOURCE_COLOR, SOURCE_NAME } from '../lib/colors.ts';
import { compact, dateTime, duration, integer, modelLabel, money } from '../lib/format.ts';
import { useI18n } from '../lib/i18n.tsx';
import { Panel, Swatch } from './Panel.tsx';

export function SessionsTable({ sessions, projects }: { sessions: SessionSummary[]; projects: string[] }) {
  const { t, locale } = useI18n();
  const max = sessions[0]?.c ?? 0;
  return (
    <Panel title={t('sessions.title')}>
      {sessions.length === 0 ? (
        <p className="text-sm text-ink-3">{t('sessions.empty')}</p>
      ) : (
        <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-ink-3">
              <tr>
                <th scope="col" className="pb-3 pr-4 font-medium">{t('sessions.project')}</th>
                <th scope="col" className="pb-3 pr-4 font-medium">{t('sessions.tool')}</th>
                <th scope="col" className="pb-3 pr-4 font-medium">{t('sessions.model')}</th>
                <th scope="col" className="pb-3 pr-4 font-medium">{t('sessions.start')}</th>
                <th scope="col" className="pb-3 pr-4 text-right font-medium">{t('sessions.duration')}</th>
                <th scope="col" className="pb-3 pr-4 text-right font-medium">{t('sessions.requests')}</th>
                <th scope="col" className="pb-3 pr-4 text-right font-medium">{t('sessions.tokens')}</th>
                <th scope="col" className="pb-3 text-right font-medium">{t('sessions.cost')}</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {sessions.map((s) => (
                <tr key={`${s.s}-${s.id}`} className="border-t border-line transition-colors hover:bg-surface-2/60">
                  <th scope="row" className="max-w-56 truncate py-2.5 pr-4 text-left font-normal text-ink" title={projects[s.p]}>
                    {projects[s.p] ?? '?'}
                  </th>
                  <td className="py-2.5 pr-4 text-ink-2">
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      <Swatch color={SOURCE_COLOR[s.s]} />
                      {SOURCE_NAME[s.s]}
                    </span>
                  </td>
                  <td className="max-w-48 truncate py-2.5 pr-4 text-ink-2">{modelLabel(s.m)}</td>
                  <td className="whitespace-nowrap py-2.5 pr-4 text-ink-2">{dateTime(s.start, locale)}</td>
                  <td className="whitespace-nowrap py-2.5 pr-4 text-right text-ink-2">{duration(s.end - s.start)}</td>
                  <td className="py-2.5 pr-4 text-right text-ink-2">{integer(s.n, locale)}</td>
                  <td className="py-2.5 pr-4 text-right text-ink-2">{compact(s.t, locale)}</td>
                  <td className="py-2.5 text-right">
                    <span className="relative inline-block min-w-20 font-semibold text-ink">
                      {money(s.c, locale)}
                      <span aria-hidden="true" className="absolute -bottom-1 right-0 h-0.5 rounded-full bg-accent/70" style={{ width: `${max > 0 ? (s.c / max) * 100 : 0}%` }} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
