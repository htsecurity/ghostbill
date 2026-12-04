import type { SourceId } from '../../../src/core/report-types.ts';

/** Fixed order: colour follows the tool, never its rank. Validated on the dark surface (docs/decisions.md). */
export const SOURCE_ORDER: readonly SourceId[] = ['claude-code', 'cowork', 'codex', 'opencode'];

export const SOURCE_COLOR: Record<SourceId, string> = {
  'claude-code': '#338ced',
  cowork: '#e76624',
  codex: '#00a888',
  opencode: '#d28e05',
};

export const SOURCE_NAME: Record<SourceId, string> = {
  'claude-code': 'Claude Code',
  cowork: 'Claude Cowork',
  codex: 'Codex',
  opencode: 'OpenCode',
};

export type TokenClass = 'input' | 'output' | 'cacheRead' | 'cacheWrite';

export const TOKEN_ORDER: readonly TokenClass[] = ['input', 'output', 'cacheRead', 'cacheWrite'];

export const TOKEN_COLOR: Record<TokenClass, string> = {
  input: '#e24d8b',
  output: '#0aac23',
  cacheRead: '#9887ef',
  cacheWrite: '#eb6263',
};

/** Single-hue sequential ramp for magnitude, dark (low) to light (high) on the dark surface. */
export const HEAT_RAMP: readonly string[] = ['#2b2640', '#3d3170', '#5945a8', '#7a63d9', '#a593ff', '#d3c9ff'];
export const HEAT_EMPTY = '#201c2d';

export const ACCENT = '#9d87ff';
export const PLAN_LINE = '#d9d4e8';
export const GRID = '#2d2940';
/** Chart surface, used for the gap ring around active dots and between stacked bars. */
export const SURFACE = '#1a1724';
export const HOVER_FILL = 'rgb(157 135 255 / 0.08)';
export const AXIS_TEXT = '#8f8aa5';

/** Picks a ramp step for a value, on a square-root scale so a few huge days do not flatten the rest. */
export function heatColor(value: number, max: number): string {
  if (value <= 0 || max <= 0) return HEAT_EMPTY;
  const share = Math.sqrt(value / max);
  const index = Math.min(HEAT_RAMP.length - 1, Math.floor(share * HEAT_RAMP.length));
  return HEAT_RAMP[index] ?? HEAT_EMPTY;
}
