import type { PlanSetting, Provider, Report, ScanStatus } from '../../../src/core/report-types.ts';

export type ReportResult = { kind: 'report'; report: Report } | { kind: 'scanning'; status: ScanStatus };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** The server is ours, but the payload still crosses a process boundary: check its shape before trusting it. */
function asReport(value: unknown): Report {
  if (!isObject(value) || value.version !== 1 || !Array.isArray(value.facts) || !Array.isArray(value.plans) || !Array.isArray(value.sources)) {
    throw new Error('Unexpected report format. Restart ghostbill to load the matching dashboard.');
  }
  return value as unknown as Report;
}

function asStatus(value: unknown): ScanStatus {
  if (!isObject(value) || typeof value.phase !== 'string') throw new Error('Unexpected status format');
  return value as unknown as ScanStatus;
}

async function errorMessage(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (isObject(body) && typeof body.error === 'string') return body.error;
  } catch {
    // Not JSON: fall through to the status text.
  }
  return `${res.status} ${res.statusText}`;
}

export async function fetchReport(refresh: boolean, signal?: AbortSignal): Promise<ReportResult> {
  const res = await fetch(refresh ? '/api/report?refresh=1' : '/api/report', { signal });
  if (res.status === 202) return { kind: 'scanning', status: asStatus(await res.json()) };
  if (!res.ok) throw new Error(await errorMessage(res));
  return { kind: 'report', report: asReport(await res.json()) };
}

export async function fetchStatus(signal?: AbortSignal): Promise<ScanStatus> {
  const res = await fetch('/api/status', { signal });
  if (!res.ok) throw new Error(await errorMessage(res));
  return asStatus(await res.json());
}

export type PlanInput = Pick<PlanSetting, 'active' | 'name' | 'monthlyUsd'>;

export async function savePlans(plans: Partial<Record<Provider, PlanInput>>): Promise<Report> {
  const res = await fetch('/api/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plans }),
  });
  if (!res.ok) throw new Error(await errorMessage(res));
  return asReport(await res.json());
}
