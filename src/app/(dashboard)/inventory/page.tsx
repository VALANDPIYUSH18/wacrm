'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeftRight,
  Loader2,
  MapPin,
  Minus,
  Package,
  PackageCheck,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { InventoryItem } from '@/lib/governance/types';

interface CatalogProduct {
  id: string;
  title: string;
  sku: string | null;
  price: number;
  currency: string;
}

export default function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Adjust stock modal
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustProductId, setAdjustProductId] = useState('');
  const [adjustLocation, setAdjustLocation] = useState('Main Warehouse');
  const [adjustQuantity, setAdjustQuantity] = useState('0');
  const [adjustThreshold, setAdjustThreshold] = useState('5');
  const [savingAdjust, setSavingAdjust] = useState(false);

  // Transfer stock modal
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferProductId, setTransferProductId] = useState('');
  const [fromLocation, setFromLocation] = useState('Main Warehouse');
  const [toLocation, setToLocation] = useState('');
  const [transferQty, setTransferQty] = useState('1');
  const [savingTransfer, setSavingTransfer] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [invRes, prodRes] = await Promise.all([
        fetch('/api/inventory'),
        fetch('/api/products'),
      ]);
      const invJson = await invRes.json();
      const prodJson = await prodRes.json();

      if (!invRes.ok) throw new Error(invJson.error || 'Failed to load inventory');
      setItems(invJson.items || []);
      if (prodRes.ok) {
        const list: CatalogProduct[] = prodJson.products || [];
        setProducts(list);
        if (list.length > 0) {
          setAdjustProductId((prev) => prev || list[0].id);
          setTransferProductId((prev) => prev || list[0].id);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadData();
    });
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  const locations = useMemo(() => {
    const set = new Set<string>();
    items.forEach((item) => {
      if (item.location_name) set.add(item.location_name);
    });
    return Array.from(set).sort();
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (locationFilter !== 'all' && item.location_name !== locationFilter) {
        return false;
      }
      if (lowStockOnly && item.quantity_on_hand > item.reorder_threshold) {
        return false;
      }
      if (!q) return true;
      const title = item.product?.title?.toLowerCase() ?? '';
      const sku = (item.sku || item.product?.sku || '').toLowerCase();
      const loc = item.location_name.toLowerCase();
      return title.includes(q) || sku.includes(q) || loc.includes(q);
    });
  }, [items, locationFilter, lowStockOnly, search]);

  const stats = useMemo(() => {
    const totalUnits = items.reduce((sum, i) => sum + i.quantity_on_hand, 0);
    const lowStock = items.filter((i) => i.quantity_on_hand <= i.reorder_threshold).length;
    return {
      entries: items.length,
      totalUnits,
      lowStock,
      locationsCount: locations.length,
    };
  }, [items, locations.length]);

  const handleQuickDelta = async (item: InventoryItem, delta: number) => {
    try {
      const res = await fetch('/api/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: item.product_id,
          locationName: item.location_name,
          quantityOnHandDelta: delta,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to adjust stock');
      toast.success(
        `${item.product?.title || 'Item'} (${item.location_name}): ${json.item.quantity_on_hand} on hand`
      );
      void loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Adjustment failed');
    }
  };

  const handleSaveAdjustment = async () => {
    if (!adjustProductId || !adjustLocation.trim()) {
      toast.error('Select a product and enter a warehouse/location name');
      return;
    }
    setSavingAdjust(true);
    try {
      const res = await fetch('/api/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: adjustProductId,
          locationName: adjustLocation.trim(),
          newQuantityOnHand: Math.max(0, Number(adjustQuantity) || 0),
          reorderThreshold: Math.max(0, Number(adjustThreshold) || 0),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update stock');
      toast.success('Inventory updated');
      setAdjustOpen(false);
      void loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSavingAdjust(false);
    }
  };

  const handleTransfer = async () => {
    if (!transferProductId || !fromLocation.trim() || !toLocation.trim()) {
      toast.error('Product, source location, and destination location are required');
      return;
    }
    setSavingTransfer(true);
    try {
      const res = await fetch('/api/inventory/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: transferProductId,
          fromLocation: fromLocation.trim(),
          toLocation: toLocation.trim(),
          quantity: Number(transferQty),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Transfer failed');
      toast.success(`Transferred ${transferQty} units from ${fromLocation} to ${toLocation}`);
      setTransferOpen(false);
      setToLocation('');
      setTransferQty('1');
      void loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Transfer failed');
    } finally {
      setSavingTransfer(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <PackageCheck className="h-5 w-5" />
            </span>
            Multi-Location Inventory
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track real-time stock across warehouses, set reorder alerts, and transfer units atomically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setTransferOpen(true)}
            disabled={products.length === 0}
          >
            <ArrowLeftRight className="h-4 w-4 mr-1.5" />
            Transfer Stock
          </Button>
          <Button
            onClick={() => setAdjustOpen(true)}
            disabled={products.length === 0}
          >
            <SlidersHorizontal className="h-4 w-4 mr-1.5" />
            Adjust / Add Location
          </Button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card className="surface-elevated rounded-2xl">
          <CardHeader className="pb-2">
            <CardDescription>Tracked Stock Rows</CardDescription>
            <CardTitle className="text-2xl">{stats.entries}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="surface-elevated rounded-2xl">
          <CardHeader className="pb-2">
            <CardDescription>Total Units On Hand</CardDescription>
            <CardTitle className="text-2xl">{stats.totalUnits}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="surface-elevated rounded-2xl">
          <CardHeader className="pb-2">
            <CardDescription>Warehouses / Locations</CardDescription>
            <CardTitle className="text-2xl">{stats.locationsCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="surface-elevated rounded-2xl">
          <CardHeader className="pb-2">
            <CardDescription>Low Stock Alerts</CardDescription>
            <CardTitle className={`text-2xl ${stats.lowStock > 0 ? 'text-amber-500' : ''}`}>
              {stats.lowStock}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product, SKU, or location..."
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by location"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
          >
            <option value="all">All Locations ({locations.length})</option>
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <Button
            variant={lowStockOnly ? 'default' : 'outline'}
            size="sm"
            onClick={() => setLowStockOnly((prev) => !prev)}
          >
            <AlertTriangle className="h-3.5 w-3.5 mr-1.5" />
            Low Stock Only
          </Button>
        </div>
      </div>

      {loading ? (
        <Card>
          <CardContent className="flex items-center justify-center py-20 text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading inventory...
          </CardContent>
        </Card>
      ) : filteredItems.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <Package className="h-12 w-12 text-muted-foreground/50 mb-3" />
            <h3 className="text-base font-semibold">No inventory records match</h3>
            <p className="text-sm text-muted-foreground max-w-sm mt-1">
              {products.length === 0
                ? 'Add products in the Products catalog first, then assign warehouse stock here.'
                : 'Use "Adjust / Add Location" to initialize stock for any product warehouse.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="surface-elevated rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Location</th>
                  <th className="px-4 py-3 font-medium">On Hand</th>
                  <th className="px-4 py-3 font-medium">Reorder At</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredItems.map((item) => {
                  const isOut = item.quantity_on_hand <= 0;
                  const isLow = !isOut && item.quantity_on_hand <= item.reorder_threshold;
                  return (
                    <tr key={item.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {item.product?.title || 'Unknown Product'}
                        </div>
                        <div className="text-xs text-muted-foreground font-mono">
                          SKU: {item.sku || item.product?.sku || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 text-foreground">
                          <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                          {item.location_name}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums">
                        {item.quantity_on_hand}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground tabular-nums">
                        {item.reorder_threshold}
                      </td>
                      <td className="px-4 py-3">
                        {isOut ? (
                          <Badge variant="destructive">Out of Stock</Badge>
                        ) : isLow ? (
                          <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-500">
                            Low Stock
                          </Badge>
                        ) : (
                          <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30">
                            In Stock
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-7 w-7"
                            aria-label="Decrease stock by 1"
                            disabled={item.quantity_on_hand <= 0}
                            onClick={() => void handleQuickDelta(item, -1)}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-7 w-7"
                            aria-label="Increase stock by 1"
                            onClick={() => void handleQuickDelta(item, 1)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setTransferProductId(item.product_id);
                              setFromLocation(item.location_name);
                              setTransferQty('1');
                              setTransferOpen(true);
                            }}
                          >
                            Transfer
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Adjust / Create Location Stock Modal */}
      <Dialog open={adjustOpen} onOpenChange={setAdjustOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust or Add Warehouse Stock</DialogTitle>
            <DialogDescription>
              Set the exact on-hand count and reorder alert threshold for a product location.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="adjust-product">Product</Label>
              <select
                id="adjust-product"
                value={adjustProductId}
                onChange={(e) => setAdjustProductId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} {p.sku ? `(${p.sku})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adjust-location">Warehouse / Location Name</Label>
              <Input
                id="adjust-location"
                value={adjustLocation}
                onChange={(e) => setAdjustLocation(e.target.value)}
                placeholder="e.g. Main Warehouse, Surat Store"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="adjust-qty">Quantity On Hand</Label>
                <Input
                  id="adjust-qty"
                  type="number"
                  min={0}
                  value={adjustQuantity}
                  onChange={(e) => setAdjustQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="adjust-threshold">Reorder Threshold</Label>
                <Input
                  id="adjust-threshold"
                  type="number"
                  min={0}
                  value={adjustThreshold}
                  onChange={(e) => setAdjustThreshold(e.target.value)}
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjustOpen(false)} disabled={savingAdjust}>
              Cancel
            </Button>
            <Button onClick={handleSaveAdjustment} disabled={savingAdjust}>
              {savingAdjust && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Stock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Transfer Stock Modal */}
      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowLeftRight className="h-5 w-5 text-primary" />
              Transfer Stock Between Locations
            </DialogTitle>
            <DialogDescription>
              Atomically deducts units from the source warehouse and credits the destination warehouse.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="transfer-product">Product</Label>
              <select
                id="transfer-product"
                value={transferProductId}
                onChange={(e) => setTransferProductId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} {p.sku ? `(${p.sku})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="transfer-from">From Location</Label>
                <Input
                  id="transfer-from"
                  value={fromLocation}
                  onChange={(e) => setFromLocation(e.target.value)}
                  placeholder="Main Warehouse"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="transfer-to">To Location</Label>
                <Input
                  id="transfer-to"
                  value={toLocation}
                  onChange={(e) => setToLocation(e.target.value)}
                  placeholder="e.g. Mumbai Hub"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="transfer-qty">Quantity to Transfer</Label>
              <Input
                id="transfer-qty"
                type="number"
                min={1}
                value={transferQty}
                onChange={(e) => setTransferQty(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setTransferOpen(false)} disabled={savingTransfer}>
              Cancel
            </Button>
            <Button onClick={handleTransfer} disabled={savingTransfer}>
              {savingTransfer && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirm Transfer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
