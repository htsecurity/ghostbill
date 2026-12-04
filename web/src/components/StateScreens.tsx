import type { ReactNode } from 'react';
import type { ScanStatus } from '../../../src/core/report-types.ts';
import { integer } from '../lib/format.ts';
import { useI18n } from '../lib/i18n.tsx';
import { Logo } from './TopBar.tsx';

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6 py-16">
      <Logo />
      {children}
    </main>
  );
}

export function ScanScreen({ status }: { status: ScanStatus | null }) {
  const { t, locale } = useI18n();
  const share = status !== null && status.bytesTotal > 0 ? status.bytesDone / status.bytesTotal : 0;
  return (
    <Shell>
      <h1 className="mt-6 text-3xl font-bold tracking-tight">{t('scan.title')}</h1>
      <div className="mt-6 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-label={t('scan.title')}>
        <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out" style={{ width: `${Math.max(3, share * 100)}%` }} />
      </div>
      <p className="tabular mt-3 text-sm text-ink-2" aria-live="polite">
        {status !== null && status.filesTotal > 0 ? t('scan.progress', { done: integer(status.filesDone, locale), total: integer(status.filesTotal, locale) }) : '…'}
      </p>
      <p className="mt-6 text-sm text-ink-3">{t('scan.hint')}</p>
    </Shell>
  );
}

export function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <Shell>
      <h1 className="mt-6 text-3xl font-bold tracking-tight">{t('error.title')}</h1>
      <p className="mt-3 rounded-xl bg-surface px-4 py-3 text-sm text-critical">{message}</p>
      <button type="button" onClick={onRetry} className="mt-6 min-h-11 self-start rounded-full bg-ink px-5 text-sm font-semibold text-bg hover:opacity-90">
        {t('error.retry')}
      </button>
    </Shell>
  );
}

export function EmptyScreen() {
  const { t } = useI18n();
  return (
    <Shell>
      <h1 className="mt-6 text-3xl font-bold tracking-tight">{t('empty.title')}</h1>
      <p className="mt-3 leading-relaxed text-ink-2">{t('empty.body')}</p>
      <pre className="mt-4 rounded-xl bg-surface px-4 py-3 text-sm text-ink">npx ghostbill --demo</pre>
    </Shell>
  );
}
