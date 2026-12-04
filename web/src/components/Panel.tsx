import { useId, type ReactNode } from 'react';
import clsx from 'clsx';

interface PanelProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Panel({ title, description, actions, className, children }: PanelProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={clsx('panel flex min-w-0 flex-col p-5 sm:p-6', className)}>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id={id} className="text-lg font-semibold tracking-tight text-ink">
            {title}
          </h2>
          {description !== undefined && <p className="mt-1 text-sm text-ink-3">{description}</p>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
}

/** A radio group drawn as pills; arrow keys move between options. */
export function Segmented<T extends string>({ label, value, options, onChange, size = 'md' }: SegmentedProps<T>) {
  const move = (delta: number): void => {
    const index = options.findIndex((o) => o.value === value);
    const next = options[(index + delta + options.length) % options.length];
    if (next !== undefined) onChange(next.value);
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex shrink-0 rounded-full border border-line bg-bg/60 p-1"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          move(1);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          move(-1);
        }
      }}
    >
      {options.map((o) => {
        const checked = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={clsx(
              'whitespace-nowrap rounded-full font-medium transition-colors duration-200',
              size === 'sm' ? 'px-3 py-1 text-xs' : 'min-h-9 px-3.5 py-1.5 text-sm',
              checked ? 'bg-ink text-bg' : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Swatch({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden="true" className={clsx('inline-block size-2.5 shrink-0 rounded-[3px]', className)} style={{ backgroundColor: color }} />;
}
