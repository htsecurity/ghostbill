import type { ReactNode } from 'react';
import { Swatch } from '../Panel.tsx';

export interface TooltipItem {
  key: string;
  label: string;
  color: string;
  value: string;
}

interface ChartTooltipProps {
  title: string;
  items: TooltipItem[];
  footer?: ReactNode;
}

export function ChartTooltip({ title, items, footer }: ChartTooltipProps) {
  return (
    <div className="min-w-44 rounded-xl border border-axis bg-surface-2/95 px-3.5 py-3 text-sm shadow-xl backdrop-blur-sm">
      <p className="mb-2 font-medium text-ink">{title}</p>
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.key} className="flex items-center justify-between gap-4 text-ink-2">
            <span className="flex items-center gap-2">
              <Swatch color={item.color} />
              {item.label}
            </span>
            <span className="tabular text-ink">{item.value}</span>
          </li>
        ))}
      </ul>
      {footer !== undefined && <div className="mt-2 border-t border-line pt-2 text-ink-2">{footer}</div>}
    </div>
  );
}

export function Legend({ items }: { items: { key: string; label: string; color: string; value?: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-2 text-ink-2">
          <Swatch color={item.color} />
          <span>{item.label}</span>
          {item.value !== undefined && <span className="font-semibold text-ink">{item.value}</span>}
        </li>
      ))}
    </ul>
  );
}
