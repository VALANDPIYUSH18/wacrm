'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface MetaHealthIssue {
  entityType: string;
  description: string;
  solution: string | null;
}

interface MetaHealthPayload {
  checkedAt: string;
  whatsapp: {
    configured: boolean;
    connected: boolean;
    registered: boolean;
    quality: {
      rating: 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';
      label: string;
    };
    messagingLimit: {
      tier: string;
      label: string;
      dailyUniqueCustomers: number | null;
    };
    canSendMessage: string | null;
    healthIssues: MetaHealthIssue[];
    phoneNumber: string | null;
    verifiedName: string | null;
    error: string | null;
  };
  socialChannels: Array<{
    id: string;
    channel: 'instagram' | 'messenger';
    externalAccountId: string;
    handleOrName: string | null;
    webhookSubscribed: boolean;
    healthy: boolean;
    error: string | null;
  }>;
  planQuota: {
    planTier: string;
    status: string;
    isTrialExpired: boolean;
    currentMonthlyBroadcasts: number;
    maxMonthlyBroadcasts: number;
    remainingMonthlyBroadcasts: number;
    canSendBroadcast: boolean;
  };
}

interface MetaHealthCardProps {
  /** Compact strip for /broadcasts; expanded layout adds full diagnostic details. */
  compact?: boolean;
}

function qualityBadgeClass(rating: 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN'): string {
  if (rating === 'GREEN') {
    return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500';
  }
  if (rating === 'YELLOW') {
    return 'border-amber-500/30 bg-amber-500/10 text-amber-500';
  }
  if (rating === 'RED') {
    return 'border-red-500/30 bg-red-500/10 text-red-400';
  }
  return 'border-border bg-muted text-muted-foreground';
}

export function MetaHealthCard({ compact = false }: MetaHealthCardProps) {
  const [data, setData] = useState<MetaHealthPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadHealth = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await fetch('/api/meta/health', { cache: 'no-store' });
      if (!res.ok) return;
      const json = (await res.json()) as MetaHealthPayload;
      setData(json);
    } catch {
      // Keep quiet on background health check failure
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadHealth(false);
    });
    return () => {
      cancelled = true;
    };
  }, [loadHealth]);

  if (loading && !data) {
    return (
      <Card className="border-border bg-card">
        <CardContent className="flex items-center gap-2.5 py-4 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin text-primary" />
          <span>Checking Meta WhatsApp, Facebook &amp; Message Limit health...</span>
        </CardContent>
      </Card>
    );
  }

  if (!data) return null;

  const { whatsapp, socialChannels, planQuota } = data;
  const messenger = socialChannels.find((c) => c.channel === 'messenger');
  const instagram = socialChannels.find((c) => c.channel === 'instagram');
  const quotaPct =
    planQuota.maxMonthlyBroadcasts > 0
      ? Math.min(
          100,
          Math.round(
            (planQuota.currentMonthlyBroadcasts / planQuota.maxMonthlyBroadcasts) * 100
          )
        )
      : 0;

  return (
    <Card className="border-border bg-card">
      <CardContent className={compact ? 'p-4 space-y-3' : 'p-5 space-y-4'}>
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">
              Meta Account Health &amp; Message Limits
            </h3>
            {whatsapp.connected && whatsapp.verifiedName && (
              <Badge variant="outline" className="text-[11px] font-normal">
                {whatsapp.verifiedName}
                {whatsapp.phoneNumber ? ` · ${whatsapp.phoneNumber}` : ''}
              </Badge>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadHealth(true)}
            disabled={refreshing}
            className="h-7 gap-1.5 text-xs"
          >
            <RefreshCw className={`size-3 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Checking...' : 'Check Health'}
          </Button>
        </div>

        {/* 3 Diagnostic Tiles */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {/* 1. WhatsApp Quality & Meta 24h Messaging Limit */}
          <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Gauge className="size-3.5 text-primary" />
                Meta 24h Message Limit
              </span>
              {whatsapp.connected ? (
                <Badge
                  variant="outline"
                  className={`text-[10px] ${qualityBadgeClass(whatsapp.quality.rating)}`}
                >
                  Quality: {whatsapp.quality.label}
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px] text-amber-500 border-amber-500/30">
                  {whatsapp.configured ? 'Token Error' : 'Not Connected'}
                </Badge>
              )}
            </div>

            {whatsapp.connected ? (
              <div className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-lg font-bold text-foreground">
                    {whatsapp.messagingLimit.label}
                  </span>
                  {whatsapp.canSendMessage && (
                    <span
                      className={`text-[11px] font-medium ${
                        whatsapp.canSendMessage === 'AVAILABLE'
                          ? 'text-emerald-500'
                          : whatsapp.canSendMessage === 'LIMITED'
                            ? 'text-amber-500'
                            : 'text-red-400'
                      }`}
                    >
                      Status: {whatsapp.canSendMessage}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {whatsapp.registered
                    ? 'Webhook active · unique customers / 24h tier'
                    : 'Credentials valid · complete registration to receive events'}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">
                  {whatsapp.error || 'Connect your Meta WhatsApp Business number to view quality & tier limits.'}
                </p>
                <Link
                  href="/settings?tab=whatsapp"
                  className="inline-block text-xs font-medium text-primary hover:underline"
                >
                  Configure WhatsApp →
                </Link>
              </div>
            )}
          </div>

          {/* 2. CRM Plan Monthly Broadcast Quota */}
          <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Workspace Broadcast Quota
              </span>
              <Badge variant="outline" className="text-[10px] capitalize">
                {planQuota.planTier} · {planQuota.isTrialExpired ? 'Trial Ended' : planQuota.status}
              </Badge>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-lg font-bold text-foreground tabular-nums">
                  {planQuota.currentMonthlyBroadcasts} / {planQuota.maxMonthlyBroadcasts}
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {planQuota.remainingMonthlyBroadcasts} left this month
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full ${
                    quotaPct >= 90 ? 'bg-amber-500' : 'bg-primary'
                  }`}
                  style={{ width: `${quotaPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* 3. Facebook Page & Instagram Live Token Health */}
          <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <MessageCircle className="size-3.5 text-primary" />
                Facebook &amp; IG Health
              </span>
              <Link
                href="/settings?tab=channels"
                className="text-[11px] font-medium text-primary hover:underline"
              >
                Manage
              </Link>
            </div>

            <div className="space-y-1.5 text-xs">
              {[
                { label: 'Facebook Page', row: messenger },
                { label: 'Instagram DM', row: instagram },
              ].map(({ label, row }) => (
                <div key={label} className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground truncate">
                    {label}
                    {row?.handleOrName ? ` (${row.handleOrName})` : ''}
                  </span>
                  {!row ? (
                    <span className="text-[11px] text-muted-foreground">Not connected</span>
                  ) : row.healthy ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500 shrink-0">
                      <CheckCircle2 className="size-3" /> Healthy
                    </span>
                  ) : (
                    <span
                      title={row.error || 'Token check failed'}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-red-400 shrink-0"
                    >
                      <XCircle className="size-3" /> Expired / Error
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Optional Meta Asset-Level Health Warnings */}
        {whatsapp.healthIssues.length > 0 && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-amber-500">
              <ShieldAlert className="size-3.5" />
              <span>Meta Account Diagnostics</span>
            </div>
            {whatsapp.healthIssues.map((issue, i) => (
              <div key={i} className="flex items-start gap-1.5 text-muted-foreground">
                <AlertTriangle className="size-3.5 text-amber-500 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-foreground">{issue.entityType}:</strong>{' '}
                  {issue.description}
                  {issue.solution ? ` — ${issue.solution}` : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
