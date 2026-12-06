export interface CartLineInput {
  productId?: string | null;
  title: string;
  sku?: string | null;
  unitPrice: number;
  quantity: number;
}

export interface ComputedOrderTotals {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  items: {
    productId?: string | null;
    title: string;
    sku?: string | null;
    unitPrice: number;
    quantity: number;
    subtotal: number;
  }[];
}

export function computeOrderTotals(
  rawItems: CartLineInput[],
  discountAmount = 0,
  taxRatePercent = 0
): ComputedOrderTotals {
  const items = rawItems
    .filter((item) => item.title.trim() && item.quantity > 0 && item.unitPrice >= 0)
    .map((item) => {
      const qty = Math.max(1, Math.round(item.quantity));
      const unitPrice = Number(item.unitPrice.toFixed(2));
      const lineSub = Number((unitPrice * qty).toFixed(2));
      return {
        productId: item.productId ?? null,
        title: item.title.trim(),
        sku: item.sku ?? null,
        unitPrice,
        quantity: qty,
        subtotal: lineSub,
      };
    });

  const subtotal = Number(
    items.reduce((acc, i) => acc + i.subtotal, 0).toFixed(2)
  );
  const discount = Number(
    Math.min(subtotal, Math.max(0, discountAmount)).toFixed(2)
  );
  const taxable = Math.max(0, subtotal - discount);
  const tax = Number(((taxable * Math.max(0, taxRatePercent)) / 100).toFixed(2));
  const total = Number((taxable + tax).toFixed(2));

  return { subtotal, discount, tax, total, items };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface PrintableDocumentInput {
  kind: 'INVOICE' | 'QUOTE';
  orderNumber: string;
  workspaceName: string;
  customerName: string;
  customerPhone?: string | null;
  currency: string;
  createdAt: string;
  status: string;
  notes?: string | null;
  totals: ComputedOrderTotals;
}

/**
 * Generate a clean, self-contained HTML document ready for browser
 * Print-to-PDF (`window.print()`). Escapes all user-provided strings.
 */
export function buildPrintableInvoiceHtml(doc: PrintableDocumentInput): string {
  const rowsHtml = doc.totals.items
    .map(
      (item) => `
      <tr>
        <td>${escapeHtml(item.title)}${item.sku ? `<div class="sku">SKU: ${escapeHtml(item.sku)}</div>` : ''}</td>
        <td class="num">${item.quantity}</td>
        <td class="num">${escapeHtml(doc.currency)} ${item.unitPrice.toFixed(2)}</td>
        <td class="num">${escapeHtml(doc.currency)} ${item.subtotal.toFixed(2)}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${doc.kind} ${escapeHtml(doc.orderNumber)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #111827; max-width: 780px; margin: 40px auto; padding: 0 24px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e5e7eb; padding-bottom: 20px; }
    .brand { font-size: 20px; font-weight: 700; }
    .kind { font-size: 26px; font-weight: 800; letter-spacing: 0.04em; color: #4f46e5; text-align: right; }
    .meta { margin-top: 20px; display: flex; justify-content: space-between; font-size: 13px; color: #4b5563; }
    table { width: 100%; border-collapse: collapse; margin-top: 28px; font-size: 13px; }
    th { text-align: left; border-bottom: 1px solid #d1d5db; padding: 10px 8px; font-size: 11px; text-transform: uppercase; color: #6b7280; }
    td { border-bottom: 1px solid #f3f4f6; padding: 12px 8px; vertical-align: top; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .sku { font-size: 11px; color: #6b7280; margin-top: 2px; }
    .totals { margin-top: 24px; margin-left: auto; width: 280px; font-size: 13px; }
    .totals div { display: flex; justify-content: space-between; padding: 5px 0; }
    .totals .grand { border-top: 2px solid #111827; margin-top: 8px; padding-top: 10px; font-size: 16px; font-weight: 700; }
    .notes { margin-top: 32px; font-size: 12px; color: #4b5563; background: #f9fafb; padding: 12px 14px; border-radius: 8px; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">${escapeHtml(doc.workspaceName)}</div>
      <div style="font-size:12px;color:#6b7280;margin-top:4px;">WhatsApp CRM Commerce</div>
    </div>
    <div>
      <div class="kind">${doc.kind}</div>
      <div style="font-size:13px;color:#374151;text-align:right;margin-top:4px;">#${escapeHtml(doc.orderNumber)}</div>
    </div>
  </div>
  <div class="meta">
    <div>
      <strong>Billed To</strong><br/>
      ${escapeHtml(doc.customerName)}<br/>
      ${doc.customerPhone ? escapeHtml(doc.customerPhone) : ''}
    </div>
    <div style="text-align:right;">
      <strong>Date:</strong> ${escapeHtml(new Date(doc.createdAt).toLocaleDateString())}<br/>
      <strong>Status:</strong> ${escapeHtml(doc.status.toUpperCase())}
    </div>
  </div>
  <table>
    <thead>
      <tr><th>Item</th><th class="num">Qty</th><th class="num">Unit Price</th><th class="num">Total</th></tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal</span><span>${escapeHtml(doc.currency)} ${doc.totals.subtotal.toFixed(2)}</span></div>
    ${doc.totals.discount > 0 ? `<div><span>Discount</span><span>-${escapeHtml(doc.currency)} ${doc.totals.discount.toFixed(2)}</span></div>` : ''}
    ${doc.totals.tax > 0 ? `<div><span>Tax</span><span>${escapeHtml(doc.currency)} ${doc.totals.tax.toFixed(2)}</span></div>` : ''}
    <div class="grand"><span>Total</span><span>${escapeHtml(doc.currency)} ${doc.totals.total.toFixed(2)}</span></div>
  </div>
  ${doc.notes ? `<div class="notes"><strong>Notes:</strong> ${escapeHtml(doc.notes)}</div>` : ''}
</body>
</html>`;
}
