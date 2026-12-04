import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import { ACCENT, AXIS_TEXT, GRID, PLAN_LINE, SURFACE } from '../../lib/colors.ts';
import type { CumulativeRow } from '../../lib/derive.ts';
import { dayLong, dayShort, money, moneyShort } from '../../lib/format.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { useReducedMotion } from '../../lib/motion.ts';
import { ChartTooltip, Legend } from './ChartTooltip.tsx';

interface CumulativeChartProps {
  rows: CumulativeRow[];
  hasPlan: boolean;
}

export function CumulativeChart({ rows, hasPlan }: CumulativeChartProps) {
  const { t, locale } = useI18n();
  const reduced = useReducedMotion();
  const last = rows.at(-1);

  const renderTooltip = ({ active, payload, label }: TooltipContentProps) => {
    const row = payload[0]?.payload as CumulativeRow | undefined;
    if (active !== true || row === undefined) return null;
    const items = [{ key: 'api', label: t('cumulative.api'), color: ACCENT, value: money(row.api, locale) }];
    if (hasPlan) items.push({ key: 'plan', label: t('cumulative.plan'), color: PLAN_LINE, value: money(row.plan, locale) });
    return <ChartTooltip title={dayLong(String(label), locale)} items={items} />;
  };

  return (
    <div className="flex flex-col gap-4">
      <Legend
        items={[
          { key: 'api', label: t('cumulative.api'), color: ACCENT, value: money(last?.api ?? 0, locale) },
          ...(hasPlan ? [{ key: 'plan', label: t('cumulative.plan'), color: PLAN_LINE, value: money(last?.plan ?? 0, locale) }] : []),
        ]}
      />
      <div className="h-72 w-full sm:h-80" role="img" aria-label={`${t('cumulative.api')}: ${money(last?.api ?? 0, locale)}. ${t('cumulative.plan')}: ${money(last?.plan ?? 0, locale)}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="api-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={ACCENT} stopOpacity={0.35} />
                <stop offset="100%" stopColor={ACCENT} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis
              dataKey="d"
              tickFormatter={(d: string) => dayShort(d, locale)}
              tick={{ fill: AXIS_TEXT, fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: GRID }}
              minTickGap={32}
            />
            <YAxis tickFormatter={(v: number) => moneyShort(v, locale)} tick={{ fill: AXIS_TEXT, fontSize: 12 }} tickLine={false} axisLine={false} width="auto" />
            <Tooltip content={renderTooltip} cursor={{ stroke: AXIS_TEXT, strokeDasharray: '3 3' }} />
            <Area
              type="monotone"
              dataKey="api"
              stroke={ACCENT}
              strokeWidth={2}
              fill="url(#api-fill)"
              isAnimationActive={!reduced}
              animationDuration={1400}
              animationEasing="ease-out"
              activeDot={{ r: 5, stroke: SURFACE, strokeWidth: 2 }}
            />
            {hasPlan && (
              <Line
                type="linear"
                dataKey="plan"
                stroke={PLAN_LINE}
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
                isAnimationActive={!reduced}
                animationDuration={1400}
                activeDot={{ r: 5, stroke: SURFACE, strokeWidth: 2 }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
