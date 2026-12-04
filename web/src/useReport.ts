import { useCallback, useEffect, useRef, useState } from 'react';
import type { Report, ScanStatus } from '../../src/core/report-types.ts';
import { fetchReport } from './lib/api.ts';

export type Load =
  | { kind: 'loading' }
  | { kind: 'scanning'; status: ScanStatus }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; report: Report };

const SCAN_POLL_MS = 400;
/** How often the dashboard asks for new log lines while the tab is visible. */
const LIVE_REFRESH_MS = 60_000;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export interface ReportState {
  load: Load;
  refreshing: boolean;
  updatedAt: number;
  retry: () => void;
  replace: (report: Report) => void;
}

export function useReport(): ReportState {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(() => Date.now());
  const [attempt, setAttempt] = useState(0);
  const ready = useRef(false);

  // First load: poll while the server does its first scan.
  useEffect(() => {
    const ctrl = new AbortController();
    const run = async (): Promise<void> => {
      try {
        for (;;) {
          const res = await fetchReport(false, ctrl.signal);
          if (res.kind === 'report') {
            ready.current = true;
            setLoad({ kind: 'ready', report: res.report });
            setUpdatedAt(Date.now());
            return;
          }
          if (res.status.phase === 'error') throw new Error(res.status.error ?? 'Scan failed');
          setLoad({ kind: 'scanning', status: res.status });
          await sleep(SCAN_POLL_MS);
        }
      } catch (error) {
        if (!ctrl.signal.aborted) setLoad({ kind: 'error', message: messageOf(error) });
      }
    };
    void run();
    return () => ctrl.abort();
  }, [attempt]);

  // Live: pick up new log lines every minute while the tab is visible.
  useEffect(() => {
    let busy = false;
    const tick = async (): Promise<void> => {
      if (!ready.current || busy || document.visibilityState !== 'visible') return;
      busy = true;
      setRefreshing(true);
      try {
        const res = await fetchReport(true);
        if (res.kind === 'report') {
          setLoad({ kind: 'ready', report: res.report });
          setUpdatedAt(Date.now());
        }
      } catch {
        // Keep showing the last good report; the next tick tries again.
      } finally {
        busy = false;
        setRefreshing(false);
      }
    };
    const id = setInterval(() => void tick(), LIVE_REFRESH_MS);
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') void tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const retry = useCallback(() => {
    setLoad({ kind: 'loading' });
    setAttempt((a) => a + 1);
  }, []);

  const replace = useCallback((report: Report) => {
    setLoad({ kind: 'ready', report });
    setUpdatedAt(Date.now());
  }, []);

  return { load, refreshing, updatedAt, retry, replace };
}
