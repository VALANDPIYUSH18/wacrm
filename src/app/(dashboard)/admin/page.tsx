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
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Building2,
  Users,
  MessageSquare,
  CreditCard,
  Search,
  RefreshCw,
  ShieldAlert,
  Activity,
} from 'lucide-react';
import { toast } from 'sonner';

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
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {loading ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="text-muted-foreground py-8 text-center"
                        >
                          Loading clients...
                        </td>
                      </tr>
                    ) : filteredClients.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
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
    </div>
  );
}
