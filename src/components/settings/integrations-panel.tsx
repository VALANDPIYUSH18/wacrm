'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Blocks,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Settings2,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { canEditSettings } from '@/lib/auth/roles';
import {
  INTEGRATION_PROVIDERS,
  type IntegrationProvider,
} from '@/lib/integrations/providers';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import { SettingsPanelHead } from './settings-panel-head';

interface IntegrationRow {
  id: string;
  provider: IntegrationProvider;
  status: 'connected' | 'disconnected' | 'error';
  store_domain: string | null;
  playbook_config: Record<string, boolean>;
  sync_stats: { last_batch_count?: number } | null;
  last_synced_at: string | null;
}

export function IntegrationsPanel() {
  const { accountRole } = useAuth();
  const canManage = accountRole ? canEditSettings(accountRole) : false;

  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [rows, setRows] = useState<IntegrationRow[]>([]);

  const [activeProvider, setActiveProvider] = useState<IntegrationProvider | null>(null);
  const [domainInput, setDomainInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [webhookSecretInput, setWebhookSecretInput] = useState('');
  const [playbooks, setPlaybooks] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [syncingProvider, setSyncingProvider] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/integrations');
      const data = await res.json().catch(() => ({}));
      if (data.migrationPending) setMigrationPending(true);
      setRows((data.integrations ?? []) as IntegrationRow[]);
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

  const openConfig = (provider: IntegrationProvider) => {
    const meta = INTEGRATION_PROVIDERS[provider];
    const existing = rows.find((r) => r.provider === provider);
    setActiveProvider(provider);
    setDomainInput(existing?.store_domain || '');
    setTokenInput('');
    setWebhookSecretInput('');
    const defaults: Record<string, boolean> = {};
    for (const p of meta.defaultPlaybooks) {
      defaults[p.key] =
        existing?.playbook_config?.[p.key] !== undefined
          ? existing.playbook_config[p.key]
          : p.enabled;
    }
    setPlaybooks(defaults);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProvider) return;
    setSaving(true);
    try {
      const res = await fetch('/api/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: activeProvider,
          store_domain: domainInput,
          credentials: tokenInput,
          webhook_secret: webhookSecretInput,
          playbook_config: playbooks,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save integration');
      toast.success(`${INTEGRATION_PROVIDERS[activeProvider].name} connected`);
      setActiveProvider(null);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async (provider: IntegrationProvider) => {
    setSyncingProvider(provider);
    try {
      const res = await fetch('/api/integrations/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Sync failed');
      toast.success(
        `${INTEGRATION_PROVIDERS[provider].name} synced (${data.recordsProcessed ?? 0} records)`
      );
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncingProvider(null);
    }
  };

  const handleDisconnect = async (provider: IntegrationProvider) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/integrations?provider=${provider}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Disconnect failed');
      toast.success(`${INTEGRATION_PROVIDERS[provider].name} disconnected`);
      setActiveProvider(null);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Disconnect failed');
    } finally {
      setSaving(false);
    }
  };

  const activeMeta = activeProvider ? INTEGRATION_PROVIDERS[activeProvider] : null;
  const activeExisting = activeProvider
    ? rows.find((r) => r.provider === activeProvider)
    : null;

  return (
    <div className="space-y-6">
      <SettingsPanelHead
        title="Store & CRM Plugins"
        description="Connect Shopify, WooCommerce, HubSpot, and Zoho CRM for product sync, order alerts, and contact synchronization."
      />

      {migrationPending && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-400">
          Run migration <code className="font-mono">043_native_integrations.sql</code> in Supabase SQL Editor to persist Store &amp; CRM integrations.
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading integrations...
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {(Object.keys(INTEGRATION_PROVIDERS) as IntegrationProvider[]).map((key) => {
            const meta = INTEGRATION_PROVIDERS[key];
            const row = rows.find((r) => r.provider === key);
            const isConnected = row?.status === 'connected';
            const isSyncing = syncingProvider === key;

            return (
              <Card key={key} className="surface-elevated flex flex-col justify-between rounded-2xl">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <Blocks className="h-4 w-4 text-primary" />
                        <CardTitle className="text-base">{meta.name}</CardTitle>
                        <Badge variant="outline" className="text-[10px]">
                          {meta.category}
                        </Badge>
                      </div>
                      <CardDescription className="mt-1">{meta.description}</CardDescription>
                    </div>
                    <Badge variant={isConnected ? 'default' : 'outline'} className="shrink-0">
                      {isConnected ? (
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Connected
                        </span>
                      ) : (
                        'Available'
                      )}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-2 text-xs">
                  {row?.store_domain && (
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Target: {row.store_domain}
                    </p>
                  )}
                  {row?.last_synced_at && (
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      Last synced: {new Date(row.last_synced_at).toLocaleString()} (
                      {row.sync_stats?.last_batch_count ?? 0} records)
                    </p>
                  )}
                  {meta.webhookPath && (
                    <p className="text-[11px] text-muted-foreground">
                      Webhook: <code className="font-mono text-foreground">{meta.webhookPath}</code>
                    </p>
                  )}
                </CardContent>

                <CardFooter className="flex items-center justify-between gap-2 pt-2">
                  {isConnected ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canManage || isSyncing}
                      onClick={() => void handleSync(key)}
                    >
                      {isSyncing ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Sync Now
                    </Button>
                  ) : (
                    <span />
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant={isConnected ? 'outline' : 'default'}
                    disabled={!canManage}
                    onClick={() => openConfig(key)}
                  >
                    <Settings2 className="mr-1.5 h-3.5 w-3.5" />
                    {isConnected ? 'Configure' : `Connect ${meta.name}`}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(activeProvider)}
        onOpenChange={(open) => {
          if (!open && !saving) setActiveProvider(null);
        }}
      >
        <DialogContent className="sm:max-w-md bg-popover border-border">
          <DialogHeader>
            <DialogTitle>Configure {activeMeta?.name}</DialogTitle>
            <DialogDescription>{activeMeta?.description}</DialogDescription>
          </DialogHeader>

          {activeMeta && (
            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="space-y-1">
                <Label>{activeMeta.domainLabel}</Label>
                <Input
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  placeholder={activeMeta.domainPlaceholder}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label>
                  {activeMeta.tokenLabel}{' '}
                  {activeExisting ? '(leave blank to keep existing)' : ''}
                </Label>
                <Input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder={activeExisting ? '••••••••••••' : 'Paste API token'}
                />
              </div>

              {activeMeta.webhookPath && (
                <div className="space-y-1">
                  <Label>Webhook Signing Secret (Optional)</Label>
                  <Input
                    type="password"
                    value={webhookSecretInput}
                    onChange={(e) => setWebhookSecretInput(e.target.value)}
                    placeholder="HMAC secret for verifying inbound order webhooks"
                  />
                </div>
              )}

              <div className="space-y-2 pt-1">
                <Label>Playbooks</Label>
                {activeMeta.defaultPlaybooks.map((pb) => (
                  <div
                    key={pb.key}
                    className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/30 px-3 py-2"
                  >
                    <span>{pb.label}</span>
                    <Switch
                      checked={Boolean(playbooks[pb.key])}
                      onCheckedChange={(v) =>
                        setPlaybooks((prev) => ({ ...prev, [pb.key]: v }))
                      }
                    />
                  </div>
                ))}
              </div>

              <DialogFooter className="flex items-center justify-between gap-2">
                {activeExisting && activeProvider ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleDisconnect(activeProvider)}
                    className="text-muted-foreground hover:text-red-500"
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Disconnect
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setActiveProvider(null)}
                    disabled={saving}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    Save
                  </Button>
                </div>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
