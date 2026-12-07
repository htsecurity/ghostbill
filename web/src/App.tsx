import { useEffect, useMemo, useState } from 'react';
import type { Report, SourceId } from '../../src/core/report-types.ts';
import { CumulativeChart } from './components/charts/CumulativeChart.tsx';
import { DailyChart } from './components/charts/DailyChart.tsx';
import { CalendarHeatmap, HourHeatmap } from './components/Heatmaps.tsx';
import { Hero } from './components/Hero.tsx';
import { PlansPanel } from './components/PlansPanel.tsx';
import { RankedList } from './components/RankedList.tsx';
import { Receipt } from './components/Receipt.tsx';
import { SessionsTable } from './components/SessionsTable.tsx';
import { ShareDialog } from './components/ShareDialog.tsx';
import { SourcesPanel } from './components/SourcesPanel.tsx';
import { EmptyScreen, ErrorScreen, ScanScreen } from './components/StateScreens.tsx';
import { TokenMix } from './components/TokenMix.tsx';
import { TopBar } from './components/TopBar.tsx';
import { SOURCE_ORDER } from './lib/colors.ts';
import {
  bill,
  byModel,
  byProject,
  bySource,
  calendarCosts,
  cumulative,
  daily,
  filterFacts,
  firstDay,
  hourGrid,
  localToday,
  maskedProjects,
  planCost,
  rangeBounds,
  tokenMix,
  topSessions,
  totals,
  type RangeKey,
} from './lib/derive.ts';
import { dayMedium, modelLabel } from './lib/format.ts';
import { useI18n } from './lib/i18n.tsx';
import { useViewState } from './lib/url-state.ts';
import { useReport } from './useReport.ts';

const CALENDAR_DAYS = 371;
const CLOCK_TICK_MS = 15_000;
const TOP_SESSIONS = 10;

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(id);
  }, []);
  return now;
}

function useDashboard(report: Report, range: RangeKey, hidden: SourceId[], today: string, projectNames: string[]) {
  return useMemo(() => {
    const selected = SOURCE_ORDER.filter((s) => !hidden.includes(s));
    const bounds = rangeBounds(range, today, firstDay(report.facts) ?? today);
    const facts = filterFacts(report.facts, bounds, selected);
    const sum = totals(facts);
    const plans = planCost(report, bounds, selected);
    const dailyRows = daily(report.facts, bounds, selected);
    return {
      selected,
      bounds,
      totals: sum,
      plans,
      bill: bill(sum, plans),
      daily: dailyRows,
      cumulative: cumulative(dailyRows, report, bounds, selected),
      perSource: bySource(facts),
      models: byModel(facts),
      projects: byProject(facts, projectNames),
      mix: tokenMix(facts),
      calendar: calendarCosts(report.facts, today, CALENDAR_DAYS, selected),
      hours: hourGrid(report.hours, bounds, selected),
      sessions: topSessions(report.sessions, bounds, selected, TOP_SESSIONS),
    };
  }, [report, range, hidden, today, projectNames]);
}

interface DashboardProps {
  report: Report;
  refreshing: boolean;
  updatedAt: number;
  onReport: (report: Report) => void;
}

function Dashboard({ report, refreshing, updatedAt, onReport }: DashboardProps) {
  const { t, locale, lang } = useI18n();
  const [view, setView] = useViewState();
  const now = useNow();
  const today = localToday(new Date(now));
  const projectNames = useMemo(
    () => (view.masked ? maskedProjects(report.facts, report.projects.length, (n) => t('privacy.project', { n })) : report.projects),
    [report, view.masked, t],
  );
  const d = useDashboard(report, view.range, view.hidden, today, projectNames);

  const toggleSource = (id: SourceId): void => {
    const hidden = view.hidden.includes(id) ? view.hidden.filter((s) => s !== id) : [...view.hidden, id];
    setView({ hidden });
  };

  const priced = t('footer.prices', {
    origin: t(`footer.origin.${report.pricing.origin}`),
    date: report.pricing.fetchedAt === null ? '' : dayMedium(report.pricing.fetchedAt.slice(0, 10), locale),
  });

  return (
    <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10">
      <TopBar
        range={view.range}
        onRange={(range) => setView({ range })}
        sources={report.sources}
        hidden={view.hidden}
        onToggleSource={toggleSource}
        updatedAt={updatedAt}
        refreshing={refreshing}
        now={now}
        masked={view.masked}
        onMasked={(masked) => setView({ masked })}
      />
      {report.demo && <p className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm text-ink">{t('demo.banner')}</p>}

      <main>
        <section className="grid items-center gap-10 py-8 lg:grid-cols-12 lg:gap-12 lg:py-12 [&>*]:min-w-0">
          <div className="lg:col-span-7">
            <Hero bill={d.bill} totals={d.totals} days={d.bounds.days} />
          </div>
          <div className="lg:col-span-5">
            <Receipt key={`${view.range}|${view.hidden.join()}|${lang}`} bill={d.bill} bounds={d.bounds} perSource={d.perSource} plans={d.plans} pricedAt={priced} />
            {d.bill.verdict !== 'empty' && <ShareDialog bill={d.bill} bounds={d.bounds} perSource={d.perSource} plans={d.plans} pricedAt={priced} />}
          </div>
        </section>

        <section aria-labelledby="cumulative-title" className="border-t border-line py-10">
          <div className="mb-6 max-w-2xl">
            <h2 id="cumulative-title" className="text-2xl font-semibold tracking-tight">
              {t('cumulative.title')}
            </h2>
            <p className="mt-1 text-ink-3">{t('cumulative.desc')}</p>
          </div>
          <CumulativeChart rows={d.cumulative} hasPlan={d.plans.items.length > 0} />
        </section>

        <div className="grid gap-5 pb-10 lg:grid-cols-12 [&>*]:min-w-0">
          <DailyChart rows={d.daily} sources={d.selected} className="lg:col-span-8" />
          <TokenMix mix={d.mix} totals={d.totals} className="lg:col-span-4" />
          <RankedList title={t('models.title')} items={d.models} format={modelLabel} className="lg:col-span-6 xl:col-span-4" />
          <RankedList title={t('projects.title')} items={d.projects} className="lg:col-span-6 xl:col-span-4" />
          <HourHeatmap cells={d.hours} className="lg:col-span-12 xl:col-span-4" />
          <CalendarHeatmap costs={d.calendar} today={today} className="lg:col-span-12" />
          <div className="lg:col-span-12">
            <SessionsTable sessions={d.sessions} projects={projectNames} />
          </div>
          <PlansPanel report={report} onReport={onReport} className="lg:col-span-7" />
          <SourcesPanel report={report} className="lg:col-span-5" />
        </div>
      </main>

      <footer className="flex flex-col gap-1 border-t border-line py-8 text-sm text-ink-3 sm:flex-row sm:justify-between">
        <p>{priced}</p>
        <p>{t('footer.privacy')}</p>
      </footer>
    </div>
  );
}

export function App() {
  const { load, refreshing, updatedAt, retry, replace } = useReport();

  if (load.kind === 'loading') return <ScanScreen status={null} />;
  if (load.kind === 'scanning') return <ScanScreen status={load.status} />;
  if (load.kind === 'error') return <ErrorScreen message={load.message} onRetry={retry} />;
  if (!load.report.sources.some((s) => s.found)) return <EmptyScreen />;
  return <Dashboard report={load.report} refreshing={refreshing} updatedAt={updatedAt} onReport={replace} />;
}
