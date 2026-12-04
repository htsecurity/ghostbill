import { useId, useState, type FormEvent } from 'react';
import type { PlanSetting, Provider, Report } from '../../../src/core/report-types.ts';
import { savePlans, type PlanInput } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import { Panel } from './Panel.tsx';

/** List prices in USD per month, checked 2026-12-04. Editable, because plans and prices change. */
const PRESETS: Record<Provider, { name: string; usd: number | null }[]> = {
  anthropic: [
    { name: 'Pro', usd: 20 },
    { name: 'Max', usd: 100 },
    { name: 'Max 20x', usd: 200 },
    { name: 'Ultra', usd: 200 },
  ],
  openai: [
    { name: 'Plus', usd: 20 },
    { name: 'Pro', usd: 200 },
    { name: 'Business', usd: null },
  ],
};

type Draft = Record<Provider, PlanInput>;
type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'error'; message: string };

function draftFrom(plans: PlanSetting[]): Draft {
  const pick = (provider: Provider): PlanInput => {
    const p = plans.find((x) => x.provider === provider);
    const fallback = PRESETS[provider][0];
    if (p === undefined || !p.active) return { active: false, name: fallback?.name ?? 'Pro', monthlyUsd: fallback?.usd ?? null };
    return { active: true, name: p.name, monthlyUsd: p.monthlyUsd };
  };
  return { anthropic: pick('anthropic'), openai: pick('openai') };
}

function PlanFields({ provider, value, detected, onChange }: { provider: Provider; value: PlanInput; detected: boolean; onChange: (v: PlanInput) => void }) {
  const { t } = useI18n();
  const id = useId();
  const presets = PRESETS[provider];
  const names = presets.some((p) => p.name === value.name) ? presets.map((p) => p.name) : [...presets.map((p) => p.name), value.name];

  return (
    <fieldset className="min-w-0 rounded-xl border border-line p-4">
      <legend className="float-left mb-1 flex w-full flex-wrap items-center gap-2 text-sm font-medium text-ink">
        {t(provider === 'anthropic' ? 'plans.anthropic' : 'plans.openai')}
        {detected && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-normal text-ink-2">{t('plans.detected')}</span>}
      </legend>
      <div className="clear-both flex flex-col gap-1 pt-1 text-sm">
        {([true, false] as const).map((active) => (
          <label key={String(active)} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-ink-2 has-[:checked]:text-ink">
            <input type="radio" name={`${id}-mode`} checked={value.active === active} onChange={() => onChange({ ...value, active })} className="size-4 accent-[var(--color-accent)]" />
            {t(active ? 'plans.active' : 'plans.inactive')}
          </label>
        ))}
      </div>
      {value.active && (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-sm text-ink-2">
            {t('plans.name')}
            <select
              value={value.name}
              onChange={(e) => {
                const preset = presets.find((p) => p.name === e.target.value);
                onChange({ ...value, name: e.target.value, monthlyUsd: preset === undefined ? value.monthlyUsd : preset.usd });
              }}
              className="mt-1 block h-11 w-full rounded-lg border border-line bg-bg px-3 text-ink"
            >
              {names.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-ink-2">
            {t('plans.price')}
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={100000}
              step="any"
              value={value.monthlyUsd ?? ''}
              onChange={(e) => onChange({ ...value, monthlyUsd: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })}
              className="tabular mt-1 block h-11 w-full rounded-lg border border-line bg-bg px-3 text-ink"
            />
          </label>
          {value.monthlyUsd === null && <p className="text-sm text-warning sm:col-span-2">{t('plans.unpriced', { name: value.name })}</p>}
        </div>
      )}
    </fieldset>
  );
}

export function PlansPanel({ report, onReport, className }: { report: Report; onReport: (r: Report) => void; className?: string }) {
  const { t } = useI18n();
  /** Null until the user edits something, so live refreshes keep showing the saved plans. */
  const [edited, setEdited] = useState<Draft | null>(null);
  const [state, setState] = useState<SaveState>({ kind: 'idle' });
  const draft = edited ?? draftFrom(report.plans);
  const dirty = edited !== null;

  const update = (provider: Provider, value: PlanInput): void => {
    setEdited({ ...draft, [provider]: value });
    setState({ kind: 'idle' });
  };

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setState({ kind: 'saving' });
    try {
      onReport(await savePlans(draft));
      setEdited(null);
      setState({ kind: 'saved' });
    } catch (error) {
      setState({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
    }
  };

  const detected = (p: Provider): boolean => report.plans.find((x) => x.provider === p)?.detected === true && !dirty;

  return (
    <Panel title={t('plans.title')} description={t('plans.desc')} className={className}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <PlanFields provider="anthropic" value={draft.anthropic} detected={detected('anthropic')} onChange={(v) => update('anthropic', v)} />
          <PlanFields provider="openai" value={draft.openai} detected={detected('openai')} onChange={(v) => update('openai', v)} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={!dirty || state.kind === 'saving'}
            className="min-h-11 rounded-full bg-ink px-5 text-sm font-semibold text-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {state.kind === 'saving' ? t('plans.saving') : t('plans.save')}
          </button>
          <p className="text-sm" role="status" aria-live="polite">
            {state.kind === 'saved' && <span className="text-good">{t('plans.saved')}</span>}
            {state.kind === 'error' && <span className="text-critical">{t('plans.error', { msg: state.message })}</span>}
          </p>
          {report.demo && <p className="w-full text-sm text-ink-3">{t('plans.demo')}</p>}
        </div>
      </form>
    </Panel>
  );
}
