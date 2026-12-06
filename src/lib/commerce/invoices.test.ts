import { describe, expect, it } from 'vitest';
import { buildPrintableInvoiceHtml, computeOrderTotals } from './invoices';

describe('commerce cart & PDF invoice helpers', () => {
  it('computes multi-item subtotals, capped discounts, tax, and grand total', () => {
    const totals = computeOrderTotals(
      [
        { title: 'Gold Ring', unitPrice: 10000, quantity: 2, sku: 'GR-01' },
        { title: 'Gift Box', unitPrice: 500, quantity: 1 },
      ],
      500,
      18
    );

    expect(totals.subtotal).toBe(20500);
    expect(totals.discount).toBe(500);
    expect(totals.tax).toBe(3600);
    expect(totals.total).toBe(23600);
    expect(totals.items).toHaveLength(2);
  });

  it('escapes HTML safely when generating printable PDF quotes/invoices', () => {
    const totals = computeOrderTotals([
      { title: '<script>alert(1)</script>Pendant', unitPrice: 2500, quantity: 1 },
    ]);
    const html = buildPrintableInvoiceHtml({
      kind: 'QUOTE',
      orderNumber: 'ORD-1001',
      workspaceName: 'Ornate Studio',
      customerName: 'Riya <VIP>',
      currency: 'INR',
      createdAt: '2026-12-07T00:00:00Z',
      status: 'draft',
      totals,
    });

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;Pendant');
    expect(html).toContain('QUOTE');
    expect(html).toContain('INR 2500.00');
  });
});
