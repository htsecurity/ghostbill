/**
 * Shapes shared by the local server and the dashboard.
 * Keep this file dependency-free: the web build imports it directly.
 */

export type SourceId = 'claude-code' | 'cowork' | 'codex' | 'opencode';

export type Provider = 'anthropic' | 'openai';

/** How a request was paid for. */
export type Billing = 'plan' | 'api' | 'free';

export interface SourceStatus {
  id: SourceId;
  found: boolean;
  files: number;
  events: number;
  /** Duplicate records dropped (same request logged more than once). */
  duplicates: number;
  error: string | null;
  /** Subscription that covers this source, if any. */
  plan: Provider | null;
}

export interface PlanSetting {
  provider: Provider;
  /** False when the user pays this provider per token instead of a subscription. */
  active: boolean;
  name: string;
  monthlyUsd: number | null;
  /** True when the plan was read from the tool's own config rather than set by the user. */
  detected: boolean;
}

/** Daily aggregate per source, model and project. Field names are short to keep the payload small. */
export interface Fact {
  /** Local date, YYYY-MM-DD. */
  d: string;
  s: SourceId;
  m: string;
  /** Index into Report.projects. */
  p: number;
  b: Billing;
  /** Requests. */
  n: number;
  i: number;
  o: number;
  cr: number;
  cw: number;
  /** Reasoning tokens (subset of o). */
  r: number;
  /** API-equivalent cost in USD (null-priced models contribute 0 and are listed in pricing.unpriced). */
  c: number;
  /** Cost of the same requests if cache reads were billed as fresh input. */
  nc: number;
  /** Money actually spent, as recorded by the tool. */
  real: number;
  /** Cost split by token class: [input, output, cache reads, cache writes]. Sums to c. */
  k: [number, number, number, number];
}

/** Hourly aggregate for the activity heatmap. */
export interface HourFact {
  d: string;
  h: number;
  s: SourceId;
  n: number;
  t: number;
  c: number;
}

export interface SessionSummary {
  id: string;
  s: SourceId;
  p: number;
  /** Model with the most requests in the session. */
  m: string;
  start: number;
  end: number;
  n: number;
  t: number;
  c: number;
}

export interface UnpricedModel {
  model: string;
  source: SourceId;
  tokens: number;
  requests: number;
}

export interface PricingInfo {
  origin: 'live' | 'cache' | 'snapshot';
  fetchedAt: string | null;
  unpriced: UnpricedModel[];
}

export interface Report {
  version: 1;
  generatedAt: string;
  timezone: string;
  demo: boolean;
  sources: SourceStatus[];
  plans: PlanSetting[];
  pricing: PricingInfo;
  projects: string[];
  facts: Fact[];
  hours: HourFact[];
  sessions: SessionSummary[];
}

export type ScanPhase = 'idle' | 'discovering' | 'scanning' | 'pricing' | 'ready' | 'error';

export interface ScanStatus {
  phase: ScanPhase;
  filesDone: number;
  filesTotal: number;
  bytesDone: number;
  bytesTotal: number;
  startedAt: number | null;
  finishedAt: number | null;
  error: string | null;
}
