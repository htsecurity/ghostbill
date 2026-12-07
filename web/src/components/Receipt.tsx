import type { CSSProperties, ReactNode } from 'react';
import { barcodeBars } from '../lib/barcode.ts';
import type { Bill, Bounds, PlanCost, Ranked } from '../lib/derive.ts';
import { dayRange, money } from '../lib/format.ts';
import { useI18n } from '../lib/i18n.tsx';
import { useCountUp } from '../lib/motion.ts';
import { receiptModel } from '../lib/receipt-model.ts';

interface ReceiptProps {
  bill: Bill;
  bounds: Bounds;
  perSource: Ranked[];
  plans: PlanCost;
  pricedAt: string;
}

function Line({ i, children, className }: { i: number; children: ReactNode; className?: string }) {
  return (
    <div className={`receipt-line ${className ?? ''}`} style={{ '--i': i } as CSSProperties}>
      {children}
    </div>
  );
}

function Row({ label, value, strong }: { label: ReactNode; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${strong === true ? 'font-bold' : ''}`}>
      <span className="min-w-0">{label}</span>
      <span className="tabular shrink-0 text-right">{value}</span>
    </div>
  );
}

const Rule = ({ double }: { double?: boolean }) => (
  <div aria-hidden="true" className={`my-3 border-t-2 ${double === true ? 'border-double border-t-4' : 'border-dashed'} border-paper-ink/40`} />
);

function Barcode({ seed }: { seed: number }) {
  const { bars } = barcodeBars(seed);
  return (
    <svg viewBox="0 0 120 28" className="h-8 min-w-24 flex-1" preserveAspectRatio="none" aria-hidden="true">
      {bars.map((b) => (
        <rect key={b.x} x={b.x} y={0} width={b.width} height={28} fill="currentColor" />
      ))}
    </svg>
  );
}

export function Receipt({ bill, bounds, perSource, plans, pricedAt }: ReceiptProps) {
  const { t, locale } = useI18n();
  const model = receiptModel(bill, perSource, plans, pricedAt, t, locale);
  const { lines, stamp } = model;
  const totalShown = useCountUp(bill.apiPrice, 900, 150 + (lines.length + 3) * 70);
  const stampDelay = `${(lines.length * 2 + plans.items.length + 9) * 70 + 300}ms`;

  let i = 0;
  const next = (): number => i++;

  return (
    <figure aria-label={t('receipt.label')} className="relative mx-auto w-full max-w-[25rem] lg:rotate-[1.2deg]">
      <div aria-hidden="true" className="absolute inset-x-6 -bottom-4 top-6 -z-10 rounded-full bg-accent/20 blur-3xl" />
      <div className="receipt-paper relative px-6 pt-7 text-[0.8rem] leading-relaxed shadow-[0_30px_60px_-20px_rgb(0_0_0/0.7)] sm:px-7">
        <Line i={next()} className="text-center">
          <p className="text-base font-extrabold tracking-[0.2em]">{t('receipt.title')}</p>
          <p className="mt-1 text-paper-muted">ghostbill</p>
        </Line>
        <Line i={next()} className="mt-4 text-center text-paper-muted">
          {dayRange(bounds.start, bounds.end, locale)}
        </Line>
        <Rule />

        {lines.length === 0 && <Line i={next()}>{t('receipt.empty')}</Line>}
        {lines.map((s) => (
          <div key={s.key} className="mb-2">
            <Line i={next()}>
              <Row label={s.label} value={s.value} />
            </Line>
            <Line i={next()} className="text-paper-muted">
              {s.detail}
            </Line>
          </div>
        ))}

        <Rule />
        <Line i={next()}>
          <Row strong label={model.subtotal.label} value={money(totalShown, locale, true)} />
        </Line>

        {model.paid !== null && (
          <>
            <Rule />
            {model.payments.map((p) => (
              <Line key={p.label} i={next()}>
                <Row label={p.label} value={p.value} />
              </Line>
            ))}
            <Line i={next()}>
              <Row strong label={model.paid.label} value={model.paid.value} />
            </Line>
          </>
        )}

        {model.result !== null && (
          <>
            <Rule double />
            <Line i={next()} className="text-base">
              <Row strong label={model.result.label} value={model.result.value} />
            </Line>
          </>
        )}

        <Line i={next()} className="mt-6 flex min-h-12 items-center justify-between gap-3 text-paper-ink/80">
          <Barcode seed={bill.apiPrice} />
          {stamp !== null && (
            <div
              aria-hidden="true"
              className="stamp pointer-events-none shrink-0 rounded-md border-[3px] border-stamp px-2.5 py-0.5 text-center text-base font-extrabold uppercase leading-tight tracking-[0.1em] text-stamp mix-blend-multiply"
              style={{ '--delay': stampDelay, fontFamily: 'var(--font-sans)', fontStretch: '80%' } as CSSProperties}
            >
              {stamp}
            </div>
          )}
        </Line>
        <Line i={next()} className="mt-3 text-center text-paper-muted">
          {model.footer}
        </Line>

      </div>
      <figcaption className="sr-only">
        {t('receipt.subtotal')}: {money(bill.apiPrice, locale, true)}. {t('receipt.youPaid')}: {money(bill.paid, locale, true)}.
      </figcaption>
    </figure>
  );
}
