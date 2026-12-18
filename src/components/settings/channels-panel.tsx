'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Loader2,
  MessageCircle,
  Send,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { canEditSettings } from '@/lib/auth/roles';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { SettingsPanelHead } from './settings-panel-head';
import { MetaHealthCard } from './meta-health-card';

interface SocialChannelRow {
  id: string;
  channel: 'instagram' | 'messenger';
  external_account_id: string;
  page_id: string | null;
  handle_or_name: string | null;
  ai_autoreply_enabled: boolean;
  capture_whatsapp_enabled: boolean;
  updated_at: string;
}

const CHANNEL_META = {
  instagram: {
    title: 'Instagram DM & Comment-to-DM',
    subtitle: 'Receive Instagram DMs, Story replies, and Post/Reel comment triggers.',
    idLabel: 'Instagram Business Account ID',
    handlePlaceholder: '@brand_official',
    webhookPath: '/api/instagram/webhook',
  },
  messenger: {
    title: 'Facebook Messenger',
    subtitle: 'Route Facebook Page messages directly into your shared inbox.',
    idLabel: 'Facebook Page ID',
    handlePlaceholder: 'Acme Store Page',
    webhookPath: '/api/messenger/webhook',
  },
} as const;

export function ChannelsPanel() {
  const { accountRole } = useAuth();
  const canManage = accountRole ? canEditSettings(accountRole) : false;

  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [channels, setChannels] = useState<SocialChannelRow[]>([]);
  const [savingChannel, setSavingChannel] = useState<string | null>(null);

  const [formState, setFormState] = useState<
    Record<
      'instagram' | 'messenger',
      {
        externalId: string;
        handle: string;
        token: string;
        aiAutoReply: boolean;
        captureWhatsapp: boolean;
      }
    >
  >({
    instagram: {
      externalId: '',
      handle: '',
      token: '',
      aiAutoReply: true,
      captureWhatsapp: true,
    },
    messenger: {
      externalId: '',
      handle: '',
      token: '',
      aiAutoReply: true,
      captureWhatsapp: true,
    },
  });

  const loadChannels = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/channels');
      const data = await res.json().catch(() => ({}));
      if (data.migrationPending) setMigrationPending(true);
      const rows = (data.channels ?? []) as SocialChannelRow[];
      setChannels(rows);
      setFormState((prev) => {
        const next = { ...prev };
        for (const r of rows) {
          next[r.channel] = {
            externalId: r.external_account_id,
            handle: r.handle_or_name || '',
            token: '',
            aiAutoReply: r.ai_autoreply_enabled,
            captureWhatsapp: r.capture_whatsapp_enabled,
          };
        }
        return next;
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadChannels();
    });
    return () => {
      cancelled = true;
    };
  }, [loadChannels]);

  const handleSave = async (ch: 'instagram' | 'messenger') => {
    const f = formState[ch];
    if (!f.externalId.trim()) {
      toast.error(`${CHANNEL_META[ch].idLabel} is required`);
      return;
    }
    setSavingChannel(ch);
    try {
      const res = await fetch('/api/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: ch,
          external_account_id: f.externalId.trim(),
          handle_or_name: f.handle.trim() || null,
          access_token: f.token.trim() || undefined,
          ai_autoreply_enabled: f.aiAutoReply,
          capture_whatsapp_enabled: f.captureWhatsapp,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save channel');
      toast.success(`${CHANNEL_META[ch].title} saved`);
      await loadChannels();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingChannel(null);
    }
  };

  const handleDisconnect = async (ch: 'instagram' | 'messenger') => {
    setSavingChannel(ch);
    try {
      const res = await fetch(`/api/channels?channel=${ch}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Disconnect failed');
      toast.success(`${ch} disconnected`);
      setFormState((prev) => ({
        ...prev,
        [ch]: {
          externalId: '',
          handle: '',
          token: '',
          aiAutoReply: true,
          captureWhatsapp: true,
        },
      }));
      await loadChannels();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not disconnect');
    } finally {
      setSavingChannel(null);
    }
  };

  return (
    <div className="space-y-6">
      <SettingsPanelHead
        title="Omnichannel Messaging"
        description="Connect Instagram DM (with Comment-to-DM & Story replies) and Facebook Messenger alongside WhatsApp."
      />

      <MetaHealthCard compact />

      {migrationPending && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-400">
          Run migration <code className="font-mono">042_omnichannel_ig_messenger.sql</code> in Supabase SQL Editor to persist Instagram and Messenger connections.
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading channel connections...
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {(['instagram', 'messenger'] as const).map((ch) => {
            const meta = CHANNEL_META[ch];
            const existing = channels.find((c) => c.channel === ch);
            const f = formState[ch];
            const busy = savingChannel === ch;

            return (
              <Card key={ch} className="surface-elevated rounded-2xl">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <MessageCircle className="h-4 w-4 text-primary" />
                        {meta.title}
                      </CardTitle>
                      <CardDescription className="mt-1">{meta.subtitle}</CardDescription>
                    </div>
                    <Badge variant={existing ? 'default' : 'outline'} className="shrink-0">
                      {existing ? (
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Connected
                        </span>
                      ) : (
                        'Not connected'
                      )}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 text-xs">
                  <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
                    Meta Webhook Callback: <code className="font-mono text-foreground">{meta.webhookPath}</code>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">{meta.idLabel}</Label>
                    <Input
                      value={f.externalId}
                      disabled={!canManage}
                      onChange={(e) =>
                        setFormState((p) => ({
                          ...p,
                          [ch]: { ...p[ch], externalId: e.target.value },
                        }))
                      }
                      placeholder="178414..."
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Display Handle / Page Name</Label>
                    <Input
                      value={f.handle}
                      disabled={!canManage}
                      onChange={(e) =>
                        setFormState((p) => ({
                          ...p,
                          [ch]: { ...p[ch], handle: e.target.value },
                        }))
                      }
                      placeholder={meta.handlePlaceholder}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">
                      Meta Page / Instagram Access Token{' '}
                      {existing ? '(leave blank to keep stored)' : ''}
                    </Label>
                    <Input
                      type="password"
                      value={f.token}
                      disabled={!canManage}
                      onChange={(e) =>
                        setFormState((p) => ({
                          ...p,
                          [ch]: { ...p[ch], token: e.target.value },
                        }))
                      }
                      placeholder={existing ? '••••••••••••' : 'EAA...'}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-foreground">AI Auto-Reply inside 24h window</span>
                    <Switch
                      disabled={!canManage}
                      checked={f.aiAutoReply}
                      onCheckedChange={(v) =>
                        setFormState((p) => ({
                          ...p,
                          [ch]: { ...p[ch], aiAutoReply: v },
                        }))
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-foreground">Capture WhatsApp number on lead</span>
                    <Switch
                      disabled={!canManage}
                      checked={f.captureWhatsapp}
                      onCheckedChange={(v) =>
                        setFormState((p) => ({
                          ...p,
                          [ch]: { ...p[ch], captureWhatsapp: v },
                        }))
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    {existing ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={!canManage || busy}
                        onClick={() => void handleDisconnect(ch)}
                        className="text-muted-foreground hover:text-red-500"
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        Disconnect
                      </Button>
                    ) : (
                      <span />
                    )}
                    <Button
                      type="button"
                      size="sm"
                      disabled={!canManage || busy}
                      onClick={() => void handleSave(ch)}
                    >
                      {busy ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      {existing ? 'Update Connection' : 'Save & Connect'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
