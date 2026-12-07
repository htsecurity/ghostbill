import { useCallback, useState } from 'react';
import type { SourceId } from '../../../src/core/report-types.ts';
import type { RangeKey } from './derive.ts';
import { SOURCE_ORDER } from './colors.ts';

const RANGES: readonly RangeKey[] = ['7d', '30d', '90d', 'ytd', 'all'];

export interface ViewState {
  range: RangeKey;
  /** Tools the user switched off. Kept as exclusions so newly found tools show up by default. */
  hidden: SourceId[];
  /** Project names replaced by "Project 1, 2…" for screenshots. */
  masked: boolean;
}

function read(): ViewState {
  const params = new URLSearchParams(window.location.search);
  const range = params.get('range');
  const hidden = (params.get('hide') ?? '').split(',').filter((s): s is SourceId => (SOURCE_ORDER as readonly string[]).includes(s));
  return { range: RANGES.includes(range as RangeKey) ? (range as RangeKey) : '30d', hidden, masked: params.get('private') === '1' };
}

function write(state: ViewState): void {
  const params = new URLSearchParams(window.location.search);
  params.set('range', state.range);
  if (state.hidden.length > 0) params.set('hide', state.hidden.join(','));
  else params.delete('hide');
  if (state.masked) params.set('private', '1');
  else params.delete('private');
  window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
}

/** Range, tool filters and the screenshot mode live in the URL, so a view can be bookmarked or reloaded. */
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
