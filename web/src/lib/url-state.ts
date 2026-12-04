import { useCallback, useState } from 'react';
import type { SourceId } from '../../../src/core/report-types.ts';
import type { RangeKey } from './derive.ts';
import { SOURCE_ORDER } from './colors.ts';

const RANGES: readonly RangeKey[] = ['7d', '30d', '90d', 'ytd', 'all'];

export interface ViewState {
  range: RangeKey;
  /** Tools the user switched off. Kept as exclusions so newly found tools show up by default. */
  hidden: SourceId[];
}

function read(): ViewState {
  const params = new URLSearchParams(window.location.search);
  const range = params.get('range');
  const hidden = (params.get('hide') ?? '').split(',').filter((s): s is SourceId => (SOURCE_ORDER as readonly string[]).includes(s));
  return { range: RANGES.includes(range as RangeKey) ? (range as RangeKey) : '30d', hidden };
}

function write(state: ViewState): void {
  const params = new URLSearchParams(window.location.search);
  params.set('range', state.range);
  if (state.hidden.length > 0) params.set('hide', state.hidden.join(','));
  else params.delete('hide');
  window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
}

/** Range and tool filters live in the URL, so a view can be bookmarked or reloaded. */
export function useViewState(): [ViewState, (patch: Partial<ViewState>) => void] {
  const [state, setState] = useState<ViewState>(read);
  const update = useCallback((patch: Partial<ViewState>) => {
    setState((prev) => {
      const next = { ...prev, ...patch };
      write(next);
      return next;
    });
  }, []);
  return [state, update];
}
