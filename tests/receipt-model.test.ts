import { describe, expect, it } from 'vitest';
import type { Bill, PlanCost, Ranked } from '../web/src/lib/derive.ts';
import type { Translate } from '../web/src/lib/messages.ts';
import { receiptModel } from '../web/src/lib/receipt-model.ts';

/** Returns the key (and its variables), so the tests check structure, not copy. */
const t: Translate = (key, vars) => (vars === undefined ? key : `${key} ${JSON.stringify(vars)}`);
const LOCALE = 'en-US';
const PRICED_AT = 'API prices from LiteLLM';

function bill(over: Partial<Bill>): Bill {
  return { apiPrice: 1000, planTotal: 100, apiSpend: 0, paid: 100, savings: 900, multiplier: 10, verdict: 'covered', ...over };
}

const SOURCES: Ranked[] = [
  { key: 'claude-code', label: 'claude-code', cost: 1000, tokens: 2_000_000, requests: 1200 },
  { key: 'codex', label: 'codex', cost: 0, tokens: 0, requests: 0 },
];

const ULTRA: PlanCost = { total: 100, items: [{ provider: 'anthropic', name: 'Ultra', monthlyUsd: 200, days: 15, cost: 100 }], unpriced: [] };
const NO_PLANS: PlanCost = { total: 0, items: [], unpriced: [] };

describe('receipt model', () => {
  it('prints a covered bill with the plan, what was saved and a thank-you', () => {
    // Arrange / Act
    const model = receiptModel(bill({}), SOURCES, ULTRA, PRICED_AT, t, LOCALE);

    // Assert
    expect(model.lines.map((l) => [l.label, l.value])).toEqual([['Claude Code', '$1,000.00']]);
    expect(model.lines[0]?.detail).toContain('1,200');
    expect(model.subtotal).toEqual({ label: 'receipt.subtotal', value: '$1,000.00' });
    expect(model.payments).toEqual([{ label: 'receipt.plan {"name":"Ultra","days":15}', value: '$100.00' }]);
    expect(model.paid).toEqual({ label: 'receipt.youPaid', value: '$100.00' });
    expect(model.result).toEqual({ label: 'receipt.saved', value: '$900.00' });
    expect(model.stamp).toBe('stamp.covered');
    expect(model.footer).toBe('receipt.thanks');
  });

  it('shows the overpaid amount as a positive number and asks to check the plan', () => {
    const model = receiptModel(bill({ apiPrice: 50, paid: 100, savings: -50, multiplier: 0.5, verdict: 'overpaid' }), SOURCES, ULTRA, PRICED_AT, t, LOCALE);

    expect(model.result).toEqual({ label: 'receipt.overpaid', value: '$50.00' });
    expect(model.stamp).toBe('stamp.check');
    expect(model.footer).toBe(PRICED_AT);
  });

  it('lists per-token spend alongside plans when both were paid', () => {
    const model = receiptModel(bill({ apiSpend: 12.5, paid: 112.5 }), SOURCES, ULTRA, PRICED_AT, t, LOCALE);

    expect(model.payments.map((p) => p.label)).toEqual(['receipt.plan {"name":"Ultra","days":15}', 'receipt.perToken']);
    expect(model.paid?.value).toBe('$112.50');
  });

  it('with no plan, prints only per-token spend and no savings line', () => {
    const model = receiptModel(bill({ planTotal: 0, apiSpend: 1000, paid: 1000, savings: 0, multiplier: null, verdict: 'no-plan' }), SOURCES, NO_PLANS, PRICED_AT, t, LOCALE);

    expect(model.payments).toEqual([{ label: 'receipt.perToken', value: '$1,000.00' }]);
    expect(model.paid).toEqual({ label: 'receipt.youPaid', value: '$1,000.00' });
    expect(model.result).toBeNull();
    expect(model.stamp).toBe('stamp.paid');
    expect(model.footer).toBe(PRICED_AT);
  });

  it('prints an empty bill with no payments, result or stamp', () => {
    const model = receiptModel(bill({ apiPrice: 0, planTotal: 0, paid: 0, savings: 0, multiplier: null, verdict: 'empty' }), [], NO_PLANS, PRICED_AT, t, LOCALE);

    expect(model.lines).toEqual([]);
    expect(model.payments).toEqual([]);
    expect(model.paid).toBeNull();
    expect(model.result).toBeNull();
    expect(model.stamp).toBeNull();
    expect(model.subtotal.value).toBe('$0.00');
  });
});
