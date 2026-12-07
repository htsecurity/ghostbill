import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Bill, Bounds, PlanCost, Ranked } from '../lib/derive.ts';
import { dayRange, money, multiplier } from '../lib/format.ts';
import { useI18n, type Translate } from '../lib/i18n.tsx';
import { receiptModel } from '../lib/receipt-model.ts';
import { renderShareCard, type ShareCard } from '../lib/share-card.ts';

interface ShareDialogProps {
  bill: Bill;
  bounds: Bounds;
  perSource: Ranked[];
  plans: PlanCost;
  pricedAt: string;
}

type Status = 'idle' | 'copied' | 'copyFailed' | 'renderFailed';

function verdictLine(bill: Bill, t: Translate, locale: string): string {
  const paid = money(bill.paid, locale);
  if (bill.verdict === 'no-plan') return t('card.noPlan', { paid });
  if (bill.verdict === 'overpaid') return t('card.overpaid', { paid });
  if (bill.multiplier === null) return t('card.paid', { paid });
  return t('card.covered', { paid, x: multiplier(bill.multiplier, locale) });
}

function buildCard({ bill, bounds, perSource, plans, pricedAt }: ShareDialogProps, t: Translate, locale: string): ShareCard {
  const model = receiptModel(bill, perSource, plans, pricedAt, t, locale);
  const period = dayRange(bounds.start, bounds.end, locale);
  return {
    lead: t('card.lead'),
    amount: money(bill.apiPrice, locale),
    verdict: verdictLine(bill, t, locale),
    period,
    cta: t('card.cta'),
    receipt: { ...model, title: t('receipt.title'), period, seed: bill.apiPrice },
  };
}

const PRIMARY = 'inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40';
const SECONDARY = 'inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-5 text-sm font-semibold text-ink transition-colors hover:border-accent/60 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40';

/** "Share the bill": draws the receipt as a 2:1 PNG (1280×640 drawn at 2×, so 2560×1280 pixels) to download or copy. */
export function ShareDialog(props: ShareDialogProps) {
  const { t, locale } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  /** Bumped on every open and close, so a render that finishes after the dialog closed (or reopened) is dropped. */
  const renderId = useRef(0);

  const open = async (): Promise<void> => {
    const id = ++renderId.current;
    setStatus('idle');
    setImage(null);
    dialog.current?.showModal();
    try {
      const blob = await renderShareCard(buildCard(props, t, locale));
      if (id !== renderId.current) return;
      setImage({ blob, url: URL.createObjectURL(blob) });
    } catch {
      if (id === renderId.current) setStatus('renderFailed');
    }
  };

  const onClose = (): void => {
    renderId.current++;
    if (image !== null) URL.revokeObjectURL(image.url);
    setImage(null);
  };

  const copy = async (): Promise<void> => {
    if (image === null) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ [image.blob.type]: image.blob })]);
      setStatus('copied');
    } catch {
      setStatus('copyFailed');
    }
  };

  const message = status === 'idle' ? (image === null ? t('share.rendering') : '') : t(`share.${status}`);

  return (
    <>
      <button type="button" onClick={() => void open()} className={`${SECONDARY} mx-auto mt-8 flex bg-surface`}>
        <Share2 aria-hidden="true" className="size-4" />
        {t('share.button')}
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="share-title"
        onClose={onClose}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        className="m-auto w-[min(94vw,760px)] rounded-[var(--radius-panel)] border border-line bg-surface p-0 text-ink shadow-[0_40px_80px_-20px_rgb(0_0_0/0.8)] backdrop:bg-bg/80 backdrop:backdrop-blur-sm"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="share-title" className="text-lg font-semibold tracking-tight">
                {t('share.title')}
              </h2>
              <p className="mt-1 text-sm text-ink-3">{t('share.desc')}</p>
            </div>
            <button type="button" onClick={() => dialog.current?.close()} aria-label={t('share.close')} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink">
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>

          <div className="mt-5 aspect-[2/1] overflow-hidden rounded-xl border border-line bg-bg">
            {image === null ? (
              <div className={status === 'renderFailed' ? 'size-full' : 'skeleton size-full'} />
            ) : (
              <img src={image.url} alt={t('share.preview', { amount: money(props.bill.apiPrice, locale), paid: money(props.bill.paid, locale) })} className="size-full" />
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {image === null ? (
              <button type="button" disabled className={PRIMARY}>
                <Download aria-hidden="true" className="size-4" />
                {t('share.download')}
              </button>
            ) : (
              <a href={image.url} download={`ghostbill-${props.bounds.start}-${props.bounds.end}.png`} className={PRIMARY}>
                <Download aria-hidden="true" className="size-4" />
                {t('share.download')}
              </a>
            )}
            <button type="button" disabled={image === null} onClick={() => void copy()} className={SECONDARY}>
              {status === 'copied' ? <Check aria-hidden="true" className="size-4 text-good" /> : <Copy aria-hidden="true" className="size-4" />}
              {t('share.copy')}
            </button>
            <p aria-live="polite" className={status === 'renderFailed' || status === 'copyFailed' ? 'text-sm text-critical' : 'text-sm text-ink-3'}>
              {message}
            </p>
          </div>
        </div>
      </dialog>
    </>
  );
}
