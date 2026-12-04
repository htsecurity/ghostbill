import { useState } from 'react';
import { Bar, BarChart, BarStack, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { SourceId } from '../../../../src/core/report-types.ts';
import { AXIS_TEXT, GRID, HOVER_FILL, SOURCE_COLOR, SOURCE_NAME, SURFACE } from '../../lib/colors.ts';
import type { DailyRow } from '../../lib/derive.ts';
import { dayLong, dayShort, money, moneyShort } from '../../lib/format.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { useReducedMotion } from '../../lib/motion.ts';
import { Panel, Segmented } from '../Panel.tsx';
import { ChartTooltip, Legend } from './ChartTooltip.tsx';

interface DailyChartProps {
  rows: DailyRow[];
  sources: readonly SourceId[];
  className?: string;
}

type View = 'chart' | 'table';

export function DailyChart({ rows, sources, className }: DailyChartProps) {
  const { t, locale } = useI18n();
  const reduced = useReducedMotion();
  const [view, setView] = useState<View>('chart');
  const used = sources.filter((s) => rows.some((r) => (r[s] ?? 0) > 0));

  const renderTooltip = ({ active, payload, label }: TooltipContentProps) => {
    const row = payload[0]?.payload as DailyRow | undefined;
    if (active !== true || row === undefined) return null;
    return (
      <ChartTooltip
        title={dayLong(String(label), locale)}
        items={used.map((s) => ({ key: s, label: SOURCE_NAME[s], color: SOURCE_COLOR[s], value: money(row[s] ?? 0, locale) }))}
        footer={
          <span className="flex justify-between gap-4">
            {t('table.total')}
            <span className="tabular font-semibold text-ink">{money(row.total, locale)}</span>
          </span>
        }
      />
    );
  };

  return (
    <Panel
      title={t('daily.title')}
      description={t('daily.desc')}
      className={className}
      actions={
        <Segmented size="sm" label={t('daily.title')} value={view} onChange={setView} options={[{ value: 'chart', label: t('view.chart') }, { value: 'table', label: t('view.table') }]} />
      }
    >
      {used.length > 1 && <Legend items={used.map((s) => ({ key: s, label: SOURCE_NAME[s], color: SOURCE_COLOR[s] }))} />}
      {view === 'chart' ? (
        <div className="mt-4 h-64 min-h-64 w-full flex-1 sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="18%">
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="d" tickFormatter={(d: string) => dayShort(d, locale)} tick={{ fill: AXIS_TEXT, fontSize: 12 }} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={28} />
              <YAxis tickFormatter={(v: number) => moneyShort(v, locale)} tick={{ fill: AXIS_TEXT, fontSize: 12 }} tickLine={false} axisLine={false} width="auto" />
              <Tooltip content={renderTooltip} cursor={{ fill: HOVER_FILL }} />
              <BarStack stackId="cost" radius={[4, 4, 0, 0]}>
                {used.map((s) => (
                  <Bar
                    key={s}
                    dataKey={s}
                    name={SOURCE_NAME[s]}
                    fill={SOURCE_COLOR[s]}
                    stroke={SURFACE}
                    strokeWidth={1}
                    maxBarSize={24}
                    isAnimationActive={!reduced}
                    animationDuration={900}
                  />
                ))}
              </BarStack>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-4 h-72 min-h-64 grow overflow-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface-2 text-left text-ink-2">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">{t('table.date')}</th>
                {used.map((s) => (
                  <th key={s} scope="col" className="px-3 py-2 text-right font-medium">{SOURCE_NAME[s]}</th>
                ))}
                <th scope="col" className="px-3 py-2 text-right font-medium">{t('table.total')}</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {[...rows].reverse().map((r) => (
                <tr key={r.d} className="border-t border-line">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal text-ink-2">{dayLong(r.d, locale)}</th>
                  {used.map((s) => (
                    <td key={s} className="px-3 py-1.5 text-right">{money(r[s] ?? 0, locale)}</td>
                  ))}
                  <td className="px-3 py-1.5 text-right font-semibold">{money(r.total, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
