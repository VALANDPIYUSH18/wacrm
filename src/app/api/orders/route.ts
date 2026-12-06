import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { computeOrderTotals, type CartLineInput } from '@/lib/commerce/invoices';

export async function GET() {
  try {
    const ctx = await requireRole('viewer');
    const { data: orders, error } = await ctx.supabase
      .from('orders')
      .select('*, contact:contacts(id, name, phone), items:order_items(*)')
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({ orders: [], migrationPending: true });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ orders: orders ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = await req.json().catch(() => ({}));

    const contactId = body.contact_id ? String(body.contact_id).trim() : null;
    const currency = String(body.currency ?? 'INR').trim() || 'INR';
    const discount = Number(body.discount ?? 0) || 0;
    const taxRatePercent = Number(body.tax_rate_percent ?? 0) || 0;
    const notes = body.notes ? String(body.notes).trim() : null;
    const status = body.status === 'confirmed' ? 'confirmed' : 'draft';
    const rawItems = Array.isArray(body.items) ? (body.items as CartLineInput[]) : [];

    const totals = computeOrderTotals(rawItems, discount, taxRatePercent);
    if (totals.items.length === 0) {
      return NextResponse.json(
        { error: 'At least one valid line item is required.' },
        { status: 400 }
      );
    }

    const orderNumber = `ORD-${Date.now().toString().slice(-6)}`;

    // Resolve profile.id for created_by FK on orders
    const { data: profileRow } = await ctx.supabase
      .from('profiles')
      .select('id')
      .eq('user_id', ctx.userId)
      .maybeSingle();

    const { data: order, error: orderErr } = await ctx.supabase
      .from('orders')
      .insert({
        account_id: ctx.accountId,
        contact_id: contactId,
        order_number: orderNumber,
        status,
        payment_status: 'unpaid',
        subtotal: totals.subtotal,
        discount: totals.discount,
        tax: totals.tax,
        total: totals.total,
        currency,
        notes,
        created_by: profileRow?.id ?? null,
      })
      .select()
      .single();

    if (orderErr) {
      return NextResponse.json({ error: orderErr.message }, { status: 500 });
    }

    const lineRows = totals.items.map((item) => ({
      order_id: order.id,
      account_id: ctx.accountId,
      product_id: item.productId || null,
      title: item.title,
      sku: item.sku || null,
      unit_price: item.unitPrice,
      quantity: item.quantity,
      subtotal: item.subtotal,
    }));

    const { data: insertedItems } = await ctx.supabase
      .from('order_items')
      .insert(lineRows)
      .select();

    return NextResponse.json(
      { order: { ...order, items: insertedItems ?? lineRows } },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}
