'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Clock,
  Loader2,
  Plus,
  Route,
  Save,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useCan } from '@/hooks/use-can';
import type { CannedReply } from '@/lib/inbox/canned-replies';
import {
  defaultRoutingSettings,
  type RoutingSettings,
  type WeekdayKey,
} from '@/lib/inbox/routing';
import type { CsatSummary } from '@/lib/inbox/csat';

const WEEKDAYS: { key: WeekdayKey; label: string }[] = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];

export function InboxRoutingPanel() {
  const canEditSettings = useCan('edit-settings');
  const canSend = useCan('send-messages');

  const [loading, setLoading] = useState(true);
  const [savingRouting, setSavingRouting] = useState(false);
  const [settings, setSettings] = useState<RoutingSettings>(() =>
    defaultRoutingSettings('')
  );
  const [migrationPending, setMigrationPending] = useState(false);

  // Canned replies state
  const [replies, setReplies] = useState<CannedReply[]>([]);
  const [shortcut, setShortcut] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [creatingReply, setCreatingReply] = useState(false);

  // CSAT summary
  const [csatSummary, setCsatSummary] = useState<CsatSummary | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [routingRes, repliesRes, csatRes] = await Promise.all([
        fetch('/api/inbox/routing'),
        fetch('/api/inbox/canned-replies'),
        fetch('/api/inbox/csat'),
      ]);
      const [routingJson, repliesJson, csatJson] = await Promise.all([
        routingRes.json().catch(() => ({})),
        repliesRes.json().catch(() => ({})),
        csatRes.json().catch(() => ({})),
      ]);

      if (routingJson.settings) setSettings(routingJson.settings);
      if (routingJson.migrationPending || repliesJson.migrationPending) {
        setMigrationPending(true);
      }
      if (Array.isArray(repliesJson.replies)) setReplies(repliesJson.replies);
      if (csatJson.summary) setCsatSummary(csatJson.summary);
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

  const handleSaveRouting = async () => {
    setSavingRouting(true);
    try {
      const res = await fetch('/api/inbox/routing', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save routing settings');
      }
      if (data.settings) setSettings(data.settings);
      toast.success('Inbox routing, SLA & CSAT settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingRouting(false);
    }
  };

  const handleAddReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shortcut.trim() || !title.trim() || !content.trim()) {
      toast.error('Shortcut, title, and message body are required.');
      return;
    }
    setCreatingReply(true);
    try {
      const res = await fetch('/api/inbox/canned-replies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shortcut, title, content }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to create snippet');
      setReplies((prev) => [...prev, data.reply]);
      setShortcut('');
      setTitle('');
      setContent('');
      toast.success(`Saved /${data.reply.shortcut}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add reply');
    } finally {
      setCreatingReply(false);
    }
  };

  const handleDeleteReply = async (id: string) => {
    try {
      const res = await fetch(`/api/inbox/canned-replies/${id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      setReplies((prev) => prev.filter((r) => r.id !== id));
      toast.success('Snippet removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  if (loading) {
    return (
      <Card className="surface-elevated rounded-2xl">
        <CardContent className="flex items-center justify-center py-16 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading inbox settings...
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {migrationPending && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-400">
          Run migration <code className="font-mono">040_phase1_inbox_routing_csat_canned.sql</code> in Supabase SQL Editor to persist Canned Replies, Auto-Routing, SLA, and CSAT data.
        </div>
      )}

      {/* 1. Canned Quick Replies */}
      <Card className="surface-elevated rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Zap className="h-4 w-4 text-primary" />
            Canned Quick Replies (/)
          </CardTitle>
          <CardDescription>
            Type <code className="rounded bg-muted px-1">/shortcut</code> in the Inbox composer to insert saved replies. Supports{' '}
            <code className="rounded bg-muted px-1">{'{{contact.name}}'}</code>,{' '}
            <code className="rounded bg-muted px-1">{'{{contact.company}}'}</code>, and{' '}
            <code className="rounded bg-muted px-1">{'{{agent.name}}'}</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {canSend && (
            <form onSubmit={handleAddReply} className="grid gap-3 rounded-xl border border-border/70 bg-muted/30 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cr-shortcut" className="text-xs">
                    Shortcut
                  </Label>
                  <Input
                    id="cr-shortcut"
                    value={shortcut}
                    onChange={(e) => setShortcut(e.target.value)}
                    placeholder="e.g. pricing"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cr-title" className="text-xs">
                    Title
                  </Label>
                  <Input
                    id="cr-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Standard Pricing Plans"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cr-content" className="text-xs">
                  Message Template
                </Label>
                <Textarea
                  id="cr-content"
                  rows={2}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Hi {{contact.name}}, here is our pricing sheet..."
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={creatingReply}>
                  {creatingReply ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Add Quick Reply
                </Button>
              </div>
            </form>
          )}

          {replies.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No canned quick replies saved yet.
            </p>
          ) : (
            <div className="divide-y divide-border/70 rounded-xl border border-border/70">
              {replies.map((r) => (
                <div key={r.id} className="flex items-start justify-between gap-3 p-3.5">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-mono text-[11px] text-primary">
                        /{r.shortcut}
                      </Badge>
                      <span className="truncate text-sm font-medium text-foreground">
                        {r.title}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                      {r.content}
                    </p>
                  </div>
                  {canEditSettings && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => void handleDeleteReply(r.id)}
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={`Delete /${r.shortcut}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Auto-Routing, Business Hours & SLA */}
      <Card className="surface-elevated rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Route className="h-4 w-4 text-primary" />
            Auto-Routing, Business Hours &amp; SLA
          </CardTitle>
          <CardDescription>
            Automatically distribute inbound chats across online agents, enforce first-response SLAs, and send after-hours replies.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-muted/25 p-4">
            <div>
              <p className="text-sm font-medium text-foreground">Auto-Assign Inbound Chats</p>
              <p className="text-xs text-muted-foreground">
                Route new unassigned conversations automatically to online team members.
              </p>
            </div>
            <Switch
              checked={settings.auto_assign_enabled}
              disabled={!canEditSettings}
              onCheckedChange={(val) =>
                setSettings((prev) => ({ ...prev, auto_assign_enabled: val }))
              }
            />
          </div>

          {settings.auto_assign_enabled && (
            <div className="grid gap-3 sm:grid-cols-2">
              {(['round_robin', 'least_busy'] as const).map((strategy) => (
                <button
                  key={strategy}
                  type="button"
                  disabled={!canEditSettings}
                  onClick={() => setSettings((prev) => ({ ...prev, strategy }))}
                  className={`rounded-xl border p-3.5 text-left transition-all ${
                    settings.strategy === strategy
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-muted/20 hover:border-primary/40'
                  }`}
                >
                  <p className="text-sm font-semibold text-foreground">
                    {strategy === 'round_robin' ? 'Round Robin' : 'Least Busy'}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {strategy === 'round_robin'
                      ? 'Rotates evenly through online agents in turn.'
                      : 'Routes to the online agent with the fewest open threads.'}
                  </p>
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sla-mins" className="flex items-center gap-1.5 text-xs">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                First-Response SLA (minutes, 0 = off)
              </Label>
              <Input
                id="sla-mins"
                type="number"
                min={0}
                max={1440}
                disabled={!canEditSettings}
                value={settings.sla_first_response_minutes}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    sla_first_response_minutes: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bh-tz" className="text-xs">
                Business Hours Timezone (IANA)
              </Label>
              <Input
                id="bh-tz"
                disabled={!canEditSettings}
                value={settings.timezone}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, timezone: e.target.value }))
                }
                placeholder="Asia/Kolkata"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-border/70 bg-muted/25 p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Business Hours &amp; Out-of-Office Auto-Reply
                </p>
                <p className="text-xs text-muted-foreground">
                  Send an automated reply once per 12h when customers message outside working hours.
                </p>
              </div>
              <Switch
                checked={settings.business_hours_enabled}
                disabled={!canEditSettings}
                onCheckedChange={(val) =>
                  setSettings((prev) => ({ ...prev, business_hours_enabled: val }))
                }
              />
            </div>

            {settings.business_hours_enabled && (
              <div className="space-y-3 pt-2">
                <div className="grid gap-2">
                  {WEEKDAYS.map(({ key, label }) => {
                    const day = settings.business_hours[key];
                    return (
                      <div key={key} className="flex flex-wrap items-center gap-2 text-xs">
                        <label className="flex w-16 items-center gap-2 font-medium">
                          <Switch
                            checked={day.enabled}
                            disabled={!canEditSettings}
                            onCheckedChange={(checked) =>
                              setSettings((prev) => ({
                                ...prev,
                                business_hours: {
                                  ...prev.business_hours,
                                  [key]: { ...day, enabled: checked },
                                },
                              }))
                            }
                          />
                          {label}
                        </label>
                        <Input
                          type="time"
                          disabled={!canEditSettings || !day.enabled}
                          value={day.start}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              business_hours: {
                                ...prev.business_hours,
                                [key]: { ...day, start: e.target.value },
                              },
                            }))
                          }
                          className="h-8 w-28"
                        />
                        <span className="text-muted-foreground">to</span>
                        <Input
                          type="time"
                          disabled={!canEditSettings || !day.enabled}
                          value={day.end}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              business_hours: {
                                ...prev.business_hours,
                                [key]: { ...day, end: e.target.value },
                              },
                            }))
                          }
                          className="h-8 w-28"
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ooo-msg" className="text-xs">
                    Out-of-Office Message
                  </Label>
                  <Textarea
                    id="ooo-msg"
                    rows={2}
                    disabled={!canEditSettings}
                    value={settings.out_of_office_message}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        out_of_office_message: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
            )}
          </div>

          {/* CSAT Surveys */}
          <div className="space-y-3 rounded-xl border border-border/70 bg-muted/25 p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <Star className="h-4 w-4 text-amber-400" />
                  CSAT Post-Resolution Surveys
                </p>
                <p className="text-xs text-muted-foreground">
                  Automatically send a 1–5 rating survey when an agent marks a chat as Closed.
                </p>
              </div>
              <Switch
                checked={settings.csat_enabled}
                disabled={!canEditSettings}
                onCheckedChange={(val) =>
                  setSettings((prev) => ({ ...prev, csat_enabled: val }))
                }
              />
            </div>

            {csatSummary && csatSummary.totalResponses > 0 && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border/60 bg-card px-3 py-2 text-xs">
                <span className="font-semibold text-foreground">
                  Avg Rating: {csatSummary.averageRating} / 5
                </span>
                <span className="text-muted-foreground">
                  ({csatSummary.totalResponses} responses)
                </span>
              </div>
            )}

            {settings.csat_enabled && (
              <div className="space-y-1.5 pt-1">
                <Label htmlFor="csat-prompt" className="text-xs">
                  Survey Prompt Sent on Close
                </Label>
                <Textarea
                  id="csat-prompt"
                  rows={2}
                  disabled={!canEditSettings}
                  value={settings.csat_prompt}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, csat_prompt: e.target.value }))
                  }
                />
              </div>
            )}
          </div>

          {canEditSettings && (
            <div className="flex justify-end">
              <Button onClick={handleSaveRouting} disabled={savingRouting}>
                {savingRouting ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                Save Routing &amp; CSAT Settings
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
