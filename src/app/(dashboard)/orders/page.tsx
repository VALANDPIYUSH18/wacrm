'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  FileText,
  Loader2,
  Plus,
  Printer,
  Receipt,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/hooks/use-auth';
import { formatCurrency } from '@/lib/currency';
import { createClient } from '@/lib/supabase/client';
import {
  buildPrintableInvoiceHtml,
  computeOrderTotals,
  type CartLineInput,
} from '@/lib/commerce/invoices';
import type { Product } from '@/lib/commerce/types';
import type { Contact } from '@/types';

interface OrderItemRow {
  id: string;
  title: string;
  sku: string | null;
  unit_price: number;
  quantity: number;
  subtotal: number;
}

interface OrderRow {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  currency: string;
  notes: string | null;
  created_at: string;
  contact?: { id: string; name?: string | null; phone?: string | null } | null;
  items?: OrderItemRow[];
}

export default function OrdersPage() {
  const { account, defaultCurrency } = useAuth();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedContactId, setSelectedContactId] = useState('');
  const [orderStatus, setOrderStatus] = useState<'draft' | 'confirmed'>('draft');
  const [discount, setDiscount] = useState('0');
  const [taxRate, setTaxRate] = useState('0');
  const [notes, setNotes] = useState('');
  const [cartLines, setCartLines] = useState<CartLineInput[]>([
    { title: '', unitPrice: 0, quantity: 1 },
  ]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const [ordersRes, productsRes, contactsRes] = await Promise.all([
        fetch('/api/orders').then((r) => r.json().catch(() => ({}))),
        fetch('/api/products').then((r) => r.json().catch(() => ({}))),
        supabase
          .from('contacts')
          .select('id, name, phone')
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      if (Array.isArray(ordersRes.orders)) setOrders(ordersRes.orders);
      if (Array.isArray(productsRes.products)) setProducts(productsRes.products);
      if (Array.isArray(contactsRes.data)) {
        setContacts(contactsRes.data as Contact[]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadAll();
    });
    return () => {
      cancelled = true;
    };
  }, [loadAll]);

  const previewTotals = computeOrderTotals(
    cartLines,
    Number(discount) || 0,
    Number(taxRate) || 0
  );

  const handleProductPick = (idx: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    setCartLines((prev) =>
      prev.map((line, i) =>
        i === idx
          ? {
              ...line,
              productId: prod.id,
              title: prod.title,
              sku: prod.sku,
              unitPrice: Number(prod.price),
            }
          : line
      )
    );
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (previewTotals.items.length === 0) {
      toast.error('Add at least one item with title and price.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contact_id: selectedContactId || null,
          status: orderStatus,
          currency: defaultCurrency || 'INR',
          discount: Number(discount) || 0,
          tax_rate_percent: Number(taxRate) || 0,
          notes,
          items: cartLines,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save order');

      toast.success(`Created ${data.order.order_number}`);
      setModalOpen(false);
      setCartLines([{ title: '', unitPrice: 0, quantity: 1 }]);
      setNotes('');
      setDiscount('0');
      setTaxRate('0');
      void loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save error');
    } finally {
      setSaving(false);
    }
  };

  const openPrintablePdf = (order: OrderRow, kind: 'INVOICE' | 'QUOTE') => {
    const totals = computeOrderTotals(
      (order.items ?? []).map((i) => ({
        title: i.title,
        sku: i.sku,
        unitPrice: Number(i.unit_price),
        quantity: Number(i.quantity),
      })),
      Number(order.discount) || 0,
      0
    );
    totals.tax = Number(order.tax) || 0;
    totals.total = Number(order.total) || totals.total;

    const html = buildPrintableInvoiceHtml({
      kind,
      orderNumber: order.order_number,
      workspaceName: account?.name || 'WACRM Workspace',
      customerName: order.contact?.name || order.contact?.phone || 'Customer',
      customerPhone: order.contact?.phone,
      currency: order.currency || defaultCurrency || 'INR',
      createdAt: order.created_at,
      status: order.status,
      notes: order.notes,
      totals,
    });

    const win = window.open('', '_blank', 'width=860,height=900');
    if (!win) {
      toast.error('Allow popups to print or save as PDF.');
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Receipt className="h-5 w-5" />
            </span>
            Orders, Quotes &amp; PDF Invoices
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Build multi-item cart orders or quotes and export branded PDF invoices in one click.
          </p>
        </div>

        <Button onClick={() => setModalOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" />
          New Order / Quote
        </Button>
      </div>

      {loading ? (
        <Card className="surface-elevated rounded-2xl">
          <CardContent className="flex items-center justify-center py-16 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading orders...
          </CardContent>
        </Card>
      ) : orders.length === 0 ? (
        <Card className="surface-elevated rounded-2xl border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <FileText className="mb-3 h-10 w-10 text-muted-foreground/50" />
            <h3 className="text-base font-semibold">No orders or quotes yet</h3>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Create multi-item cart orders from your product catalog and print/export PDF invoices or quotes.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {orders.map((order) => (
            <Card key={order.id} className="surface-elevated rounded-2xl">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="font-mono text-base">
                        #{order.order_number}
                      </CardTitle>
                      <Badge variant="outline" className="capitalize">
                        {order.status}
                      </Badge>
                      <Badge variant="secondary" className="capitalize">
                        {order.payment_status}
                      </Badge>
                    </div>
                    <CardDescription className="mt-1 text-xs">
                      {order.contact?.name || order.contact?.phone || 'Walk-in / Unlinked'} •{' '}
                      {new Date(order.created_at).toLocaleString()}
                    </CardDescription>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="mr-2 text-lg font-bold tabular-nums text-foreground">
                      {formatCurrency(Number(order.total), order.currency)}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openPrintablePdf(order, 'QUOTE')}
                    >
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      PDF Quote
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openPrintablePdf(order, 'INVOICE')}
                    >
                      <FileText className="mr-1.5 h-3.5 w-3.5" />
                      PDF Invoice
                    </Button>
                  </div>
                </div>
              </CardHeader>
              {order.items && order.items.length > 0 && (
                <CardContent className="pt-2">
                  <div className="flex flex-wrap gap-2">
                    {order.items.map((item) => (
                      <span
                        key={item.id}
                        className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs"
                      >
                        {item.quantity}× {item.title} ({formatCurrency(Number(item.subtotal), order.currency)})
                      </span>
                    ))}
                  </div>
                </CardContent>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Multi-item Cart Order / Quote Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Multi-Item Order or Quote</DialogTitle>
            <DialogDescription>
              Pick products from your catalog or enter custom line items.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateOrder} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Customer Contact</Label>
                <select
                  value={selectedContactId}
                  onChange={(e) => setSelectedContactId(e.target.value)}
                  className="border-border bg-card text-foreground h-9 w-full rounded-md border px-2.5 text-sm"
                >
                  <option value="">Unlinked / Walk-in</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name || c.phone} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Document Type</Label>
                <select
                  value={orderStatus}
                  onChange={(e) =>
                    setOrderStatus(e.target.value as 'draft' | 'confirmed')
                  }
                  className="border-border bg-card text-foreground h-9 w-full rounded-md border px-2.5 text-sm"
                >
                  <option value="draft">Draft Quote</option>
                  <option value="confirmed">Confirmed Order</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Cart Line Items</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setCartLines((prev) => [
                      ...prev,
                      { title: '', unitPrice: 0, quantity: 1 },
                    ])
                  }
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Add Item
                </Button>
              </div>

              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {cartLines.map((line, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 items-center gap-2 rounded-lg border border-border/70 bg-muted/25 p-2"
                  >
                    <select
                      value={line.productId || ''}
                      onChange={(e) => handleProductPick(idx, e.target.value)}
                      className="border-border bg-card text-foreground col-span-4 h-8 rounded border px-2 text-xs"
                    >
                      <option value="">Custom item…</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                    <Input
                      value={line.title}
                      onChange={(e) =>
                        setCartLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, title: e.target.value } : l
                          )
                        )
                      }
                      placeholder="Item name"
                      className="col-span-4 h-8 text-xs"
                    />
                    <Input
                      type="number"
                      min={1}
                      value={line.quantity}
                      onChange={(e) =>
                        setCartLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? { ...l, quantity: Math.max(1, Number(e.target.value) || 1) }
                              : l
                          )
                        )
                      }
                      className="col-span-1 h-8 text-xs"
                    />
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={line.unitPrice}
                      onChange={(e) =>
                        setCartLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? { ...l, unitPrice: Math.max(0, Number(e.target.value) || 0) }
                              : l
                          )
                        )
                      }
                      className="col-span-2 h-8 text-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={cartLines.length === 1}
                      onClick={() =>
                        setCartLines((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="col-span-1"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Discount</Label>
                <Input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Tax (%)</Label>
                <Input
                  type="number"
                  min={0}
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                />
              </div>
              <div className="flex flex-col justify-end rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-right">
                <span className="text-[11px] text-muted-foreground">Total</span>
                <span className="text-base font-bold tabular-nums">
                  {formatCurrency(previewTotals.total, defaultCurrency || 'INR')}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Notes / Terms</Label>
              <Textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Payment due within 7 days..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Save {orderStatus === 'draft' ? 'Quote' : 'Order'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
