'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Building2,
  Users,
  MessageSquare,
  CreditCard,
  Search,
  RefreshCw,
  ShieldAlert,
  Activity,
  SlidersHorizontal,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  VALID_PLAN_TIERS,
  VALID_SUBSCRIPTION_STATUSES,
  type SubscriptionStatus,
} from '@/lib/billing/admin-plan';
import type { PlanTier } from '@/lib/billing/plans';

interface ClientItem {
  id: string;
  name: string;
  created_at: string;
  owner_user_id: string;
  member_count: number;
  whatsapp_connected: boolean;
  phone_number_id: string | null;
  plan_tier: string;
  subscription_status: string;
  current_period_end: string | null;
  usage?: {
    contacts: number;
    conversations: number;
    broadcasts_30d: number;
    max_seats: number;
    max_monthly_broadcasts: number;
  };
}

interface AuditLogItem {
  id: string;
  account_id: string;
  account_name: string;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export default function AdminClientsPage() {
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [tab, setTab] = useState<'clients' | 'audit'>('clients');
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');

  // Manual Plan Management modal state
  const [editingClient, setEditingClient] = useState<ClientItem | null>(null);
  const [planTier, setPlanTier] = useState<PlanTier>('starter');
  const [subStatus, setSubStatus] = useState<SubscriptionStatus>('active');
  const [extendDays, setExtendDays] = useState('30');
  const [planNote, setPlanNote] = useState('');
  const [savingPlan, setSavingPlan] = useState(false);

  const openPlanEditor = (client: ClientItem) => {
    setEditingClient(client);
    const tier: PlanTier =
      client.plan_tier === 'growth' || client.plan_tier === 'scale'
        ? client.plan_tier
        : 'starter';
    setPlanTier(tier);
    const status: SubscriptionStatus =
      VALID_SUBSCRIPTION_STATUSES.includes(
        client.subscription_status as SubscriptionStatus
      )
        ? (client.subscription_status as SubscriptionStatus)
        : 'active';
    setSubStatus(status);
    setExtendDays('30');
    setPlanNote('');
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;
    setSavingPlan(true);
    try {
      const daysNum = Number(extendDays);
      const res = await fetch(`/api/admin/clients/${editingClient.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan_tier: planTier,
          status: subStatus,
          extend_days: daysNum > 0 ? daysNum : undefined,
          note: planNote || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update client plan');
      }
      toast.success(
        `Updated ${editingClient.name} to ${planTier} (${subStatus})`
      );
      setEditingClient(null);
      void fetchClients();
      if (tab === 'audit') void fetchAuditLogs(auditSearch);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSavingPlan(false);
    }
  };

  const fetchClients = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/clients');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to fetch clients');
      }
      setClients(data.clients || []);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Error fetching clients'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchAuditLogs = useCallback(async (query = '') => {
    setAuditLoading(true);
    try {
      const params = query ? `?q=${encodeURIComponent(query)}` : '';
      const res = await fetch(`/api/admin/audit-logs${params}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to fetch audit logs');
      }
      setAuditLogs(data.logs || []);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Error fetching audit logs'
      );
    } finally {
      setAuditLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchClients();
  }, [fetchClients]);

  useEffect(() => {
    if (tab === 'audit') {
      void fetchAuditLogs(auditSearch);
    }
  }, [tab, auditSearch, fetchAuditLogs]);

  const filteredClients = clients.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.id.toLowerCase().includes(search.toLowerCase())
  );

  const totalClients = clients.length;
  const connectedWhatsApp = clients.filter((c) => c.whatsapp_connected).length;
  const activeSubs = clients.filter(
    (c) =>
      c.subscription_status === 'active' || c.subscription_status === 'trialing'
  ).length;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Building2 className="h-5 w-5" />
            </span>
            Client Workspaces &amp; Multi-Tenant Admin
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Monitor onboarded workspaces, seat &amp; broadcast quotas, and immutable security audit logs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              tab === 'clients'
                ? void fetchClients()
                : void fetchAuditLogs(auditSearch)
            }
            disabled={loading || auditLoading}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${loading || auditLoading ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="surface-elevated rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Total Workspaces
            </CardTitle>
            <Building2 className="text-muted-foreground h-4 w-4" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{totalClients}</div>
            <p className="text-muted-foreground mt-1 text-xs">
              Active client organizations
            </p>
          </CardContent>
        </Card>

        <Card className="surface-elevated rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              WhatsApp Connected
            </CardTitle>
            <MessageSquare className="h-4 w-4 text-[#25D366]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{connectedWhatsApp}</div>
            <p className="text-muted-foreground mt-1 text-xs">
              Live numbers sending &amp; receiving
            </p>
          </CardContent>
        </Card>

        <Card className="surface-elevated rounded-2xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Active Subscriptions
            </CardTitle>
            <CreditCard className="text-primary h-4 w-4" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{activeSubs}</div>
            <p className="text-muted-foreground mt-1 text-xs">
              Paying or active trial clients
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'clients' | 'audit')}>
        <TabsList>
          <TabsTrigger value="clients" className="gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            Workspaces &amp; Quotas
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5" />
            Audit Trail
          </TabsTrigger>
        </TabsList>

        <TabsContent value="clients" className="mt-4 space-y-4">
          <div className="relative">
            <Search className="text-muted-foreground absolute top-3 left-3 h-4 w-4" />
            <Input
              placeholder="Search by client workspace name or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-card pl-9"
            />
          </div>

          <Card className="surface-elevated overflow-hidden rounded-2xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">All Clients &amp; Usage Quotas</CardTitle>
              <CardDescription>
                Real-time seat capacity, contacts, and 30-day broadcast metering per tenant.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-muted-foreground border-y text-xs font-medium uppercase">
                    <tr>
                      <th className="px-4 py-3 text-left">Workspace</th>
                      <th className="px-4 py-3 text-left">Plan &amp; Status</th>
                      <th className="px-4 py-3 text-left">WhatsApp</th>
                      <th className="px-4 py-3 text-left">Seats Quota</th>
                      <th className="px-4 py-3 text-left">30d Broadcasts</th>
                      <th className="px-4 py-3 text-right">Contacts / Chats</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {loading ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="text-muted-foreground py-8 text-center"
                        >
                          Loading clients...
                        </td>
                      </tr>
                    ) : filteredClients.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="text-muted-foreground py-8 text-center"
                        >
                          No client accounts found matching &quot;{search}&quot;.
                        </td>
                      </tr>
                    ) : (
                      filteredClients.map((client) => {
                        const maxSeats = client.usage?.max_seats ?? 2;
                        const seatPct = Math.min(
                          100,
                          Math.round((client.member_count / maxSeats) * 100)
                        );
                        const b30 = client.usage?.broadcasts_30d ?? 0;
                        const maxB = client.usage?.max_monthly_broadcasts ?? 1000;
                        const bPct = Math.min(100, Math.round((b30 / maxB) * 100));

                        return (
                          <tr
                            key={client.id}
                            className="hover:bg-muted/40 transition-colors"
                          >
                            <td className="px-4 py-3 font-medium">
                              <div className="flex flex-col">
                                <span className="text-foreground font-semibold">
                                  {client.name}
                                </span>
                                <span className="text-muted-foreground font-mono text-[11px]">
                                  {client.id}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                <Badge
                                  variant="outline"
                                  className="font-medium capitalize"
                                >
                                  {client.plan_tier}
                                </Badge>
                                <Badge
                                  variant={
                                    client.subscription_status === 'active'
                                      ? 'default'
                                      : 'secondary'
                                  }
                                  className="text-[11px] capitalize"
                                >
                                  {client.subscription_status}
                                </Badge>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              {client.whatsapp_connected ? (
                                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-500 dark:text-emerald-400">
                                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                                  Connected
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-xs">
                                  Not connected
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <div className="w-28 space-y-1">
                                <div className="flex items-center justify-between text-[11px] tabular-nums">
                                  <span className="flex items-center gap-1 text-muted-foreground">
                                    <Users className="h-3 w-3" />
                                    {client.member_count}/{maxSeats}
                                  </span>
                                  <span>{seatPct}%</span>
                                </div>
                                <Progress value={seatPct} className="h-1.5" />
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="w-32 space-y-1">
                                <div className="flex items-center justify-between text-[11px] tabular-nums">
                                  <span className="text-muted-foreground">
                                    {b30.toLocaleString()}/{maxB.toLocaleString()}
                                  </span>
                                  <span>{bPct}%</span>
                                </div>
                                <Progress value={bPct} className="h-1.5" />
                              </div>
                            </td>
                            <td className="text-muted-foreground px-4 py-3 text-right text-xs tabular-nums">
                              {(client.usage?.contacts ?? 0).toLocaleString()} /{' '}
                              {(client.usage?.conversations ?? 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openPlanEditor(client)}
                                className="h-8 gap-1.5 text-xs"
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                Manage Plan
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit" className="mt-4 space-y-4">
          <div className="relative">
            <Search className="text-muted-foreground absolute top-3 left-3 h-4 w-4" />
            <Input
              placeholder="Filter audit logs by action, entity, workspace, or actor..."
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              className="bg-card pl-9"
            />
          </div>

          <Card className="surface-elevated overflow-hidden rounded-2xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Immutable Security Audit Trail</CardTitle>
              <CardDescription>
                Latest 100 governance, approval, inventory, and order events across workspaces.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-muted-foreground border-y text-xs font-medium uppercase">
                    <tr>
                      <th className="px-4 py-3 text-left">Timestamp</th>
                      <th className="px-4 py-3 text-left">Workspace</th>
                      <th className="px-4 py-3 text-left">Actor</th>
                      <th className="px-4 py-3 text-left">Action</th>
                      <th className="px-4 py-3 text-left">Entity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {auditLoading ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-muted-foreground">
                          Loading audit logs...
                        </td>
                      </tr>
                    ) : auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-muted-foreground">
                          No audit log events recorded yet.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-muted/40 transition-colors">
                          <td className="px-4 py-3 text-xs tabular-nums text-muted-foreground">
                            {new Date(log.created_at).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-foreground">
                            {log.account_name}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {log.actor_name}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="outline" className="font-mono text-[11px]">
                              {log.action}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                            {log.entity_type} #{log.entity_id.slice(0, 8)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Manual Plan Management Modal */}
      <Dialog
        open={!!editingClient}
        onOpenChange={(open) => {
          if (!open) setEditingClient(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Manage Workspace Plan</DialogTitle>
            <DialogDescription>
              Manually override subscription tier, status, and billing period for{' '}
              <span className="font-semibold text-foreground">
                {editingClient?.name}
              </span>
              .
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSavePlan} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-plan-tier" className="text-xs">
                Plan Tier
              </Label>
              <select
                id="admin-plan-tier"
                value={planTier}
                onChange={(e) => setPlanTier(e.target.value as PlanTier)}
                className="border-border bg-card text-foreground h-9 w-full rounded-md border px-2.5 text-sm capitalize"
              >
                {VALID_PLAN_TIERS.map((tier) => (
                  <option key={tier} value={tier}>
                    {tier}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="admin-plan-status" className="text-xs">
                  Subscription Status
                </Label>
                <select
                  id="admin-plan-status"
                  value={subStatus}
                  onChange={(e) =>
                    setSubStatus(e.target.value as SubscriptionStatus)
                  }
                  className="border-border bg-card text-foreground h-9 w-full rounded-md border px-2.5 text-sm capitalize"
                >
                  {VALID_SUBSCRIPTION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-extend-days" className="text-xs">
                  Extend Period (days)
                </Label>
                <Input
                  id="admin-extend-days"
                  type="number"
                  min={0}
                  max={3650}
                  value={extendDays}
                  onChange={(e) => setExtendDays(e.target.value)}
                  placeholder="30"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-plan-note" className="text-xs">
                Audit Note (optional)
              </Label>
              <Input
                id="admin-plan-note"
                value={planNote}
                onChange={(e) => setPlanNote(e.target.value)}
                placeholder="e.g. Manual bank-transfer renewal for 1 year"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingClient(null)}
                disabled={savingPlan}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingPlan}>
                {savingPlan && (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                )}
                Save Plan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
