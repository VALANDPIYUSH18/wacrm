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
  Loader2,
  Settings2,
  Handshake,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { SAAS_PLANS, type PlanTier } from '@/lib/billing/plans';

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active (Paid)' },
  { value: 'trialing', label: 'Trialing' },
  { value: 'past_due', label: 'Past due' },
  { value: 'canceled', label: 'Canceled' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'incomplete', label: 'Incomplete' },
] as const;

const PERIOD_OPTIONS = [
  { value: '30', label: '30 days (1 month)' },
  { value: '90', label: '90 days (3 months)' },
  { value: '365', label: '365 days (1 year)' },
  { value: '14', label: '14 days (trial)' },
  { value: '0', label: 'Keep current expiry' },
] as const;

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

interface AdminPartnerItem {
  id: string;
  partner_code: string;
  company_name: string;
  payout_method: string;
  payout_details: string;
  commission_rate: number;
  status: 'pending' | 'active' | 'paused';
  referral_count: number;
  converted_count: number;
  earned_total: number;
  paid_total: number;
}

interface AdminCommissionItem {
  id: string;
  partner_code: string;
  account_name: string;
  plan_tier: string;
  commission_rate: number;
  commission_amount: number;
  currency: string;
  status: 'pending' | 'approved' | 'paid';
  payout_reference: string | null;
  created_at: string;
}

export default function AdminClientsPage() {
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [tab, setTab] = useState<'clients' | 'audit' | 'partners'>('clients');
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');
  const [partners, setPartners] = useState<AdminPartnerItem[]>([]);
  const [partnerCommissions, setPartnerCommissions] = useState<AdminCommissionItem[]>([]);
  const [partnersLoading, setPartnersLoading] = useState(false);
  const [partnersMigrationPending, setPartnersMigrationPending] = useState(false);

  // Manual Plan / Subscription modal state
  const [editingClient, setEditingClient] = useState<ClientItem | null>(null);
  const [editPlanTier, setEditPlanTier] = useState<PlanTier>('starter');
  const [editStatus, setEditStatus] = useState<string>('active');
  const [editPeriodDays, setEditPeriodDays] = useState<string>('30');
  const [savingPlan, setSavingPlan] = useState(false);

  const openPlanDialog = (client: ClientItem) => {
    setEditingClient(client);
    const tier =
      client.plan_tier in SAAS_PLANS ? (client.plan_tier as PlanTier) : 'starter';
    setEditPlanTier(tier);
    setEditStatus(client.subscription_status || 'trialing');
    setEditPeriodDays(client.subscription_status === 'trialing' ? '30' : '0');
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;
    setSavingPlan(true);
    try {
      const res = await fetch('/api/admin/clients', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: editingClient.id,
          planTier: editPlanTier,
          status: editStatus,
          periodDays: Number(editPeriodDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update plan');
      }

      const updated = data.client;
      setClients((prev) =>
        prev.map((c) =>
          c.id === editingClient.id
            ? {
                ...c,
                plan_tier: updated.plan_tier,
                subscription_status: updated.status,
                current_period_end: updated.current_period_end,
                usage: c.usage
                  ? {
                      ...c.usage,
                      max_seats: updated.max_seats,
                      max_monthly_broadcasts: updated.max_monthly_broadcasts,
                    }
                  : c.usage,
              }
            : c
        )
      );
      toast.success(
        `Updated ${editingClient.name} to ${SAAS_PLANS[editPlanTier].name} (${editStatus})`
      );
      setEditingClient(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update plan');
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
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void fetchClients();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchClients]);

  const fetchPartners = useCallback(async () => {
    setPartnersLoading(true);
    try {
      const res = await fetch('/api/admin/partners');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load partners');
      setPartnersMigrationPending(Boolean(data.migrationPending));
      setPartners(data.partners || []);
      setPartnerCommissions(data.commissions || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error loading partners');
    } finally {
      setPartnersLoading(false);
    }
  }, []);

  const handleTogglePartnerStatus = async (p: AdminPartnerItem) => {
    const nextStatus = p.status === 'active' ? 'paused' : 'active';
    const res = await fetch('/api/admin/partners', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'partner', id: p.id, status: nextStatus }),
    });
    if (res.ok) {
      toast.success(`Partner ${p.partner_code} set to ${nextStatus}`);
      void fetchPartners();
    } else {
      toast.error('Failed to update partner');
    }
  };

  const handleMarkCommissionPaid = async (c: AdminCommissionItem) => {
    const res = await fetch('/api/admin/partners', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'commission',
        id: c.id,
        status: 'paid',
        payout_reference: `MANUAL-${new Date().toISOString().slice(0, 10)}`,
      }),
    });
    if (res.ok) {
      toast.success(`Marked ${c.partner_code} payout as paid`);
      void fetchPartners();
    } else {
      toast.error('Failed to mark payout paid');
    }
  };

  useEffect(() => {
    if (tab !== 'audit') return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void fetchAuditLogs(auditSearch);
    });
    return () => {
      cancelled = true;
    };
  }, [tab, auditSearch, fetchAuditLogs]);

  useEffect(() => {
    if (tab !== 'partners') return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void fetchPartners();
    });
    return () => {
      cancelled = true;
    };
  }, [tab, fetchPartners]);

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
                : tab === 'audit'
                  ? void fetchAuditLogs(auditSearch)
                  : void fetchPartners()
            }
            disabled={loading || auditLoading || partnersLoading}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${loading || auditLoading || partnersLoading ? 'animate-spin' : ''}`}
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

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as 'clients' | 'audit' | 'partners')}
        className="w-full min-w-0"
      >
        <TabsList className="max-w-full flex-wrap justify-start group-data-horizontal/tabs:h-auto">
          <TabsTrigger value="clients" className="gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            Workspaces &amp; Quotas
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5" />
            Audit Trail
          </TabsTrigger>
          <TabsTrigger value="partners" className="gap-1.5">
            <Handshake className="h-3.5 w-3.5" />
            Partners &amp; Payouts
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
              {/* Mobile / tablet card layout (< 1024px) so Manage Plan never clips horizontally */}
              <div className="space-y-3 p-4 lg:hidden">
                {loading ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Loading clients...
                  </p>
                ) : filteredClients.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No client accounts found matching &quot;{search}&quot;.
                  </p>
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
                      <div
                        key={client.id}
                        className="rounded-xl border border-border bg-card/60 p-3.5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">
                              {client.name}
                            </p>
                            <p className="truncate font-mono text-[11px] text-muted-foreground">
                              {client.id}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openPlanDialog(client)}
                            className="h-7 shrink-0 gap-1.5 px-2.5 text-xs"
                          >
                            <Settings2 className="h-3.5 w-3.5" />
                            Manage Plan
                          </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="font-medium capitalize">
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
                          {client.current_period_end && (
                            <span className="text-[11px] text-muted-foreground tabular-nums">
                              Ends{' '}
                              {new Date(client.current_period_end).toLocaleDateString()}
                            </span>
                          )}
                          <span className="ml-auto text-xs font-medium">
                            {client.whatsapp_connected ? (
                              <span className="text-emerald-500">WA Connected</span>
                            ) : (
                              <span className="text-muted-foreground">WA Offline</span>
                            )}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-[11px] tabular-nums">
                          <div className="space-y-1">
                            <div className="flex justify-between text-muted-foreground">
                              <span>
                                Seats {client.member_count}/{maxSeats}
                              </span>
                              <span>{seatPct}%</span>
                            </div>
                            <Progress value={seatPct} className="h-1.5" />
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between text-muted-foreground">
                              <span>
                                30d {b30.toLocaleString()}/{maxB.toLocaleString()}
                              </span>
                              <span>{bPct}%</span>
                            </div>
                            <Progress value={bPct} className="h-1.5" />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="hidden overflow-x-auto lg:block">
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
                              <div className="flex flex-col gap-1">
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
                                {client.current_period_end && (
                                  <span className="text-[11px] text-muted-foreground tabular-nums">
                                    Ends{' '}
                                    {new Date(
                                      client.current_period_end
                                    ).toLocaleDateString()}
                                  </span>
                                )}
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
                                onClick={() => openPlanDialog(client)}
                                className="h-7 gap-1.5 px-2.5 text-xs"
                              >
                                <Settings2 className="h-3.5 w-3.5" />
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

        <TabsContent value="partners" className="mt-4 space-y-4">
          {partnersMigrationPending && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              Run <code className="font-mono">044_partner_program.sql</code> in Supabase SQL Editor to enable partner tracking &amp; payouts.
            </div>
          )}

          <Card className="surface-elevated overflow-hidden rounded-2xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Registered Partners &amp; Resellers</CardTitle>
              <CardDescription>
                Manage agency referral partners, revenue share percentages, and active conversion counts.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-muted-foreground border-y text-xs font-medium uppercase">
                    <tr>
                      <th className="px-4 py-3 text-left">Partner / Code</th>
                      <th className="px-4 py-3 text-left">Payout</th>
                      <th className="px-4 py-3 text-right">Referrals</th>
                      <th className="px-4 py-3 text-right">Earned / Paid</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {partnersLoading ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-muted-foreground">
                          Loading partners...
                        </td>
                      </tr>
                    ) : partners.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-muted-foreground">
                          No registered partners yet. Partners can enroll at /partner.
                        </td>
                      </tr>
                    ) : (
                      partners.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold">{p.company_name}</p>
                            <p className="font-mono text-xs text-muted-foreground">
                              {p.partner_code} · {p.commission_rate}% ·{' '}
                              <span className="capitalize">{p.status}</span>
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {p.payout_method.toUpperCase()}: {p.payout_details || 'Not set'}
                          </td>
                          <td className="px-4 py-3 text-right text-xs tabular-nums">
                            {p.referral_count} ({p.converted_count} paid)
                          </td>
                          <td className="px-4 py-3 text-right text-xs tabular-nums">
                            ₹{p.earned_total.toLocaleString()} / ₹{p.paid_total.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => handleTogglePartnerStatus(p)}
                            >
                              {p.status === 'active' ? 'Pause' : 'Activate'}
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card className="surface-elevated overflow-hidden rounded-2xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Partner Commission Ledger</CardTitle>
              <CardDescription>
                Commissions generated automatically when referred workspaces are activated.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-muted-foreground border-y text-xs font-medium uppercase">
                    <tr>
                      <th className="px-4 py-3 text-left">Partner</th>
                      <th className="px-4 py-3 text-left">Client / Plan</th>
                      <th className="px-4 py-3 text-right">Commission</th>
                      <th className="px-4 py-3 text-left">Status</th>
                      <th className="px-4 py-3 text-right">Payout</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {partnerCommissions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-muted-foreground">
                          No partner commissions accrued yet.
                        </td>
                      </tr>
                    ) : (
                      partnerCommissions.map((c) => (
                        <tr key={c.id}>
                          <td className="px-4 py-3 font-mono text-xs">{c.partner_code}</td>
                          <td className="px-4 py-3 text-xs">
                            <span className="font-medium">{c.account_name}</span> ·{' '}
                            <span className="capitalize">{c.plan_tier}</span>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">
                            {c.currency === 'USD' ? '$' : '₹'}
                            {Number(c.commission_amount).toLocaleString()}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={c.status === 'paid' ? 'default' : 'secondary'} className="capitalize text-[11px]">
                              {c.status}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {c.status === 'paid' ? (
                              <span className="inline-flex items-center gap-1 text-xs text-emerald-500">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Paid
                              </span>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                onClick={() => handleMarkCommissionPaid(c)}
                              >
                                Mark Paid
                              </Button>
                            )}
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

      {/* Manual Plan & Subscription Dialog */}
      <Dialog
        open={Boolean(editingClient)}
        onOpenChange={(open) => {
          if (!open && !savingPlan) setEditingClient(null);
        }}
      >
        <DialogContent className="sm:max-w-md bg-popover border-border">
          <DialogHeader>
            <DialogTitle>Manage Workspace Plan</DialogTitle>
            <DialogDescription>
              Update subscription tier and status for{' '}
              <span className="font-semibold text-foreground">
                {editingClient?.name}
              </span>{' '}
              after offline or manual payment.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSavePlan} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-plan-tier">Plan Tier</Label>
              <select
                id="admin-plan-tier"
                value={editPlanTier}
                onChange={(e) => setEditPlanTier(e.target.value as PlanTier)}
                className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
              >
                {(Object.keys(SAAS_PLANS) as PlanTier[]).map((tier) => {
                  const cfg = SAAS_PLANS[tier];
                  return (
                    <option key={tier} value={tier}>
                      {cfg.name} — ₹{cfg.priceInrMonthly}/mo ({cfg.limits.maxSeats}{' '}
                      seats, {cfg.limits.maxMonthlyBroadcasts.toLocaleString()}{' '}
                      broadcasts)
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-plan-status">Subscription Status</Label>
              <select
                id="admin-plan-status"
                value={editStatus}
                onChange={(e) => {
                  const nextStatus = e.target.value;
                  setEditStatus(nextStatus);
                  if (nextStatus === 'active' && editPeriodDays === '0') {
                    setEditPeriodDays('30');
                  }
                }}
                className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-plan-period">Billing Period / Expiry</Label>
              <select
                id="admin-plan-period"
                value={editPeriodDays}
                onChange={(e) => setEditPeriodDays(e.target.value)}
                className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
              >
                {PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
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
                {savingPlan ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Plan'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
