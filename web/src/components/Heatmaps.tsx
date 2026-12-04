import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { AXIS_TEXT, HEAT_EMPTY, HEAT_RAMP, heatColor } from '../lib/colors.ts';
import { addDays, type HourCell } from '../lib/derive.ts';
import { dayLong, integer, money, monthShort, percent } from '../lib/format.ts';
import { useI18n } from '../lib/i18n.tsx';
import { Panel } from './Panel.tsx';

interface Tip {
  x: number;
  y: number;
  content: ReactNode;
}

/** One shared tooltip per heatmap, positioned over the hovered cell. */
function useTip() {
  const box = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const show = (e: MouseEvent<SVGElement>, content: ReactNode): void => {
    const host = box.current?.getBoundingClientRect();
    const cell = e.currentTarget.getBoundingClientRect();
    if (host === undefined) return;
    setTip({ x: cell.left - host.left + cell.width / 2, y: cell.top - host.top, content });
  };
  const layer =
    tip === null ? null : (
      <div
        className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-axis bg-surface-2 px-3 py-2 text-xs text-ink shadow-xl"
        style={{ left: tip.x, top: tip.y - 6 }}
      >
        {tip.content}
      </div>
    );
  return { box, show, hide: () => setTip(null), layer };
}

function RampLegend() {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-1.5 text-xs text-ink-3" aria-hidden="true">
      {t('calendar.less')}
      {[HEAT_EMPTY, ...HEAT_RAMP].map((c) => (
        <span key={c} className="size-2.5 rounded-[2px]" style={{ backgroundColor: c }} />
      ))}
      {t('calendar.more')}
    </div>
  );
}

const CELL = 12;
const GAP = 3;
const WEEKS = 53;
/** A month label needs about this many week columns of room, or the SVG edge clips it. */
const LABEL_WEEKS = 2;

interface CalendarProps {
  costs: Map<string, number>;
  today: string;
  className?: string;
}

export function CalendarHeatmap({ costs, today, className }: CalendarProps) {
  const { t, locale } = useI18n();
  const { box, show, hide, layer } = useTip();
  const weekdays = t('weekday.short').split(',');

  const { cells, months, max, total, active } = useMemo(() => {
    const todayIndex = (new Date(`${today}T12:00:00`).getDay() + 6) % 7;
    const start = addDays(today, -(WEEKS - 1) * 7 - todayIndex);
    const list: { day: string; week: number; weekday: number; cost: number }[] = [];
    const monthMarks: { week: number; label: string }[] = [];
    let peak = 0;
    let sum = 0;
    let days = 0;
    for (let w = 0; w < WEEKS; w++) {
      for (let d = 0; d < 7; d++) {
        const day = addDays(start, w * 7 + d);
        if (day > today) break;
        const cost = costs.get(day) ?? 0;
        peak = Math.max(peak, cost);
        sum += cost;
        if (cost > 0) days++;
        list.push({ day, week: w, weekday: d, cost });
        if (day.endsWith('-01') || (w === 0 && d === 0)) monthMarks.push({ week: w, label: monthShort(day, locale) });
      }
    }
    return { cells: list, months: monthMarks, max: peak, total: sum, active: days };
  }, [costs, today, locale]);

  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el !== null) el.scrollLeft = el.scrollWidth;
  }, []);

  const left = 22;
  const top = 16;
  const width = left + WEEKS * (CELL + GAP);
  const height = top + 7 * (CELL + GAP);

  return (
    <Panel title={t('calendar.title')} description={t('calendar.desc')} className={className} actions={<RampLegend />}>
      <div ref={scroller} className="overflow-x-auto">
      <div ref={box} className="relative min-w-[640px] max-w-[1100px]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full"
          role="img"
          aria-label={`${t('calendar.title')}: ${money(total, locale)}, ${integer(active, locale)} / 365`}
          onMouseLeave={hide}
        >
          {months.filter((m) => m.week <= WEEKS - LABEL_WEEKS).map((m) => (
            <text key={`${m.week}-${m.label}`} x={left + m.week * (CELL + GAP)} y={10} fill={AXIS_TEXT} fontSize={10}>
              {m.label}
            </text>
          ))}
          {[0, 2, 4].map((d) => (
            <text key={d} x={0} y={top + d * (CELL + GAP) + CELL - 2} fill={AXIS_TEXT} fontSize={10}>
              {weekdays[d]}
            </text>
          ))}
          {cells.map((c) => (
            <rect
              key={c.day}
              x={left + c.week * (CELL + GAP)}
              y={top + c.weekday * (CELL + GAP)}
              width={CELL}
              height={CELL}
              rx={2.5}
              fill={heatColor(c.cost, max)}
              onMouseEnter={(e) => show(e, <><span className="text-ink-2">{dayLong(c.day, locale)}</span> <strong className="ml-2">{money(c.cost, locale)}</strong></>)}
            />
          ))}
        </svg>
        {layer}
      </div>
      </div>
    </Panel>
  );
}

interface HourProps {
  cells: HourCell[];
  className?: string;
}

const H_CELL = 14;
const H_GAP = 3;

export function HourHeatmap({ cells, className }: HourProps) {
  const { t, locale } = useI18n();
  const { box, show, hide, layer } = useTip();
  const weekdays = t('weekday.short').split(',');
  const weekdayNames = t('weekday.long').split(',');
  const max = cells.reduce((m, c) => Math.max(m, c.requests), 0);
  const left = 22;
  const top = 4;
  const width = left + 24 * (H_CELL + H_GAP);
  const height = top + 7 * (H_CELL + H_GAP) + 16;
  const busiest = cells.reduce<HourCell | null>((best, c) => (best === null || c.requests > best.requests ? c : best), null);
  const total = cells.reduce((s, c) => s + c.requests, 0);
  const share = (keep: (c: HourCell) => boolean): string => percent(total > 0 ? cells.filter(keep).reduce((s, c) => s + c.requests, 0) / total : 0, locale);
  const facts =
    busiest === null || total === 0
      ? []
      : [
          { label: t('hours.peak'), value: `${weekdayNames[busiest.weekday] ?? ''}, ${busiest.hour}:00–${busiest.hour + 1}:00` },
          { label: t('hours.weekend'), value: share((c) => c.weekday >= 5) },
          { label: t('hours.night'), value: share((c) => c.hour >= 22 || c.hour < 6) },
        ];

  return (
    <Panel title={t('hours.title')} description={t('hours.desc')} className={className}>
      <div ref={box} className="relative mb-5 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[300px] max-w-[620px]"
          role="img"
          aria-label={busiest === null ? t('hours.title') : `${t('hours.title')}: ${weekdayNames[busiest.weekday] ?? ''}, ${busiest.hour}:00`}
          onMouseLeave={hide}
        >
          {weekdays.map((w, d) => (
            <text key={w} x={0} y={top + d * (H_CELL + H_GAP) + H_CELL - 3} fill={AXIS_TEXT} fontSize={11}>
              {w}
            </text>
          ))}
          {[0, 6, 12, 18, 23].map((h) => (
            <text key={h} x={left + h * (H_CELL + H_GAP) + H_CELL / 2} y={height - 2} fill={AXIS_TEXT} fontSize={11} textAnchor="middle">
              {h}h
            </text>
          ))}
          {cells.map((c) => (
            <rect
              key={`${c.weekday}-${c.hour}`}
              x={left + c.hour * (H_CELL + H_GAP)}
              y={top + c.weekday * (H_CELL + H_GAP)}
              width={H_CELL}
              height={H_CELL}
              rx={3}
              fill={heatColor(c.requests, max)}
              onMouseEnter={(e) =>
                show(
                  e,
                  <>
                    <span className="text-ink-2">
                      {weekdayNames[c.weekday]}, {c.hour}:00–{c.hour + 1}:00
                    </span>
                    <strong className="ml-2">{t('ranked.requests', { n: integer(c.requests, locale) })}</strong>
                    <span className="ml-2 text-ink-2">{money(c.cost, locale)}</span>
                  </>,
                )
              }
            />
          ))}
        </svg>
        {layer}
      </div>
      {facts.length > 0 && (
        <dl className="divide-y divide-line border-t border-line text-sm">
          {facts.map((f) => (
            <div key={f.label} className="flex items-baseline justify-between gap-4 py-3">
              <dt className="text-ink-2">{f.label}</dt>
              <dd className="tabular font-semibold text-ink">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Panel>
  );
}
