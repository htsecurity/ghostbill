import type { SourceId } from '../../../src/core/report-types.ts';
import { SOURCE_NAME } from './colors.ts';
import type { Bill, PlanCost, Ranked } from './derive.ts';
import { compact, integer, money } from './format.ts';
import type { Translate } from './messages.ts';

export interface ReceiptRow {
  label: string;
  value: string;
}

export interface ReceiptLine extends ReceiptRow {
  key: string;
  /** "18,549 requests, 7.7B tokens" */
  detail: string;
}

/** What the printed bill says, shared by the on-screen receipt and the share image. */
export interface ReceiptModel {
  lines: ReceiptLine[];
  subtotal: ReceiptRow;
  /** Subscriptions and per-token spend; empty when nothing was paid. */
  payments: ReceiptRow[];
  paid: ReceiptRow | null;
  /** Saved or overpaid; null when there is no plan to compare with. */
  result: ReceiptRow | null;
  stamp: string | null;
  /** Bottom line: a thank-you when the plan paid off, otherwise the price source. */
  footer: string;
}

function stampFor(verdict: Bill['verdict'], t: Translate): string | null {
  if (verdict === 'covered') return t('stamp.covered');
  if (verdict === 'overpaid') return t('stamp.check');
  if (verdict === 'no-plan') return t('stamp.paid');
  return null;
}

export function receiptModel(bill: Bill, perSource: Ranked[], plans: PlanCost, pricedAt: string, t: Translate, locale: string): ReceiptModel {
  const lines = perSource
    .filter((s) => s.requests > 0)
    .map((s) => ({
      key: s.key,
      label: SOURCE_NAME[s.key as SourceId] ?? s.key,
      value: money(s.cost, locale, true),
      detail: `${t('receipt.requests', { n: integer(s.requests, locale) })}, ${t('receipt.tokens', { n: compact(s.tokens, locale) })}`,
    }));

  const payments = [
    ...plans.items.map((p) => ({ label: t('receipt.plan', { name: p.name, days: p.days }), value: money(p.cost, locale, true) })),
    ...(bill.apiSpend > 0 ? [{ label: t('receipt.perToken'), value: money(bill.apiSpend, locale, true) }] : []),
  ];

  const compared = bill.verdict === 'covered' || bill.verdict === 'overpaid';
  return {
    lines,
    subtotal: { label: t('receipt.subtotal'), value: money(bill.apiPrice, locale, true) },
    payments,
    paid: payments.length > 0 ? { label: t('receipt.youPaid'), value: money(bill.paid, locale, true) } : null,
    result: compared ? { label: bill.savings >= 0 ? t('receipt.saved') : t('receipt.overpaid'), value: money(Math.abs(bill.savings), locale, true) } : null,
    stamp: stampFor(bill.verdict, t),
    footer: bill.verdict === 'covered' ? t('receipt.thanks') : pricedAt,
  };
}
