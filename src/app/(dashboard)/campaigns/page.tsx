'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Copy,
  Link2,
  Loader2,
  MousePointerClick,
  Plus,
  Sparkles,
  Split,
  Trash2,
  Workflow,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { DripCampaign, DripStep } from '@/lib/marketing/campaigns';

interface TrackedLink {
  id: string;
  short_code: string;
  target_url: string;
  label: string | null;
  clicks_count: number;
  created_at: string;
}

export default function CampaignsPage() {
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);

  // Drip campaigns
  const [campaigns, setCampaigns] = useState<DripCampaign[]>([]);
  const [name, setName] = useState('');
  const [stopOnReply, setStopOnReply] = useState(true);
  const [steps, setSteps] = useState<DripStep[]>([
    { step_order: 1, delay_hours: 0, message_text: '' },
    { step_order: 2, delay_hours: 24, message_text: '' },
  ]);
  const [creatingDrip, setCreatingDrip] = useState(false);

  // Tracked links
  const [links, setLinks] = useState<TrackedLink[]>([]);
  const [targetUrl, setTargetUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [creatingLink, setCreatingLink] = useState(false);
  const [deletingLinkId, setDeletingLinkId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dripRes, linkRes] = await Promise.all([
        fetch('/api/campaigns/drips'),
        fetch('/api/campaigns/links'),
      ]);
      const [dripJson, linkJson] = await Promise.all([
        dripRes.json().catch(() => ({})),
        linkRes.json().catch(() => ({})),
      ]);
      if (dripJson.migrationPending || linkJson.migrationPending) {
        setMigrationPending(true);
      }
      if (Array.isArray(dripJson.campaigns)) setCampaigns(dripJson.campaigns);
      if (Array.isArray(linkJson.links)) setLinks(linkJson.links);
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

  const handleCreateDrip = async (e: React.FormEvent) => {
    e.preventDefault();
    const validSteps = steps.filter((s) => s.message_text.trim());
    if (!name.trim() || validSteps.length === 0) {
      toast.error('Provide a sequence name and at least one message step.');
      return;
    }
    setCreatingDrip(true);
    try {
      const res = await fetch('/api/campaigns/drips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          stop_on_reply: stopOnReply,
          steps: validSteps,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to create sequence');
      setCampaigns((prev) => [data.campaign, ...prev]);
      setName('');
      setSteps([
        { step_order: 1, delay_hours: 0, message_text: '' },
        { step_order: 2, delay_hours: 24, message_text: '' },
      ]);
      toast.success('Drip sequence created');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Creation failed');
    } finally {
      setCreatingDrip(false);
    }
  };

  const handleToggleDrip = async (id: string, isActive: boolean) => {
    try {
      const res = await fetch('/api/campaigns/drips', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle', id, is_active: isActive }),
      });
      if (!res.ok) throw new Error('Update failed');
      setCampaigns((prev) =>
        prev.map((c) => (c.id === id ? { ...c, is_active: isActive } : c))
      );
    } catch {
      toast.error('Could not update sequence status');
    }
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUrl.trim()) return;
    setCreatingLink(true);
    try {
      const res = await fetch('/api/campaigns/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_url: targetUrl, label: linkLabel }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to create tracked link');
      setLinks((prev) => [data.link, ...prev]);
      setTargetUrl('');
      setLinkLabel('');
      toast.success('Tracked short link ready');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create link');
    } finally {
      setCreatingLink(false);
    }
  };

  const copyTrackedUrl = async (shortCode: string) => {
    const full = `${window.location.origin}/r/${shortCode}`;
    await navigator.clipboard.writeText(full);
    toast.success('Copied tracked link');
  };

  const handleDeleteLink = async (id: string) => {
    setDeletingLinkId(id);
    try {
      const res = await fetch(`/api/campaigns/links/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete link');
      setLinks((prev) => prev.filter((l) => l.id !== id));
      toast.success('Tracked link deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete link');
    } finally {
      setDeletingLinkId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="h-5 w-5" />
          </span>
          Drip Sequences &amp; Link Attribution
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Build multi-day WhatsApp follow-up sequences that auto-stop when customers reply, and track campaign click-throughs.
        </p>
      </div>

      {migrationPending && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-400">
          Run migration <code className="font-mono">041_phase2_crm_growth_commerce.sql</code> in Supabase SQL Editor to persist drip sequences and tracked links.
        </div>
      )}

      <Tabs defaultValue="drips">
        <TabsList>
          <TabsTrigger value="drips" className="gap-1.5">
            <Workflow className="h-3.5 w-3.5" />
            Drip Sequences
          </TabsTrigger>
          <TabsTrigger value="links" className="gap-1.5">
            <Link2 className="h-3.5 w-3.5" />
            Tracked Short Links
          </TabsTrigger>
        </TabsList>

        <TabsContent value="drips" className="mt-4 space-y-6">
          <Card className="surface-elevated rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">New Drip Sequence</CardTitle>
              <CardDescription>
                Schedule multi-step follow-ups (Step 1 → Step 2 → Step 3) triggered on enrollment.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateDrip} className="space-y-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex-1 space-y-1.5">
                    <Label htmlFor="drip-name" className="text-xs">
                      Sequence Name
                    </Label>
                    <Input
                      id="drip-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. 5-Day Trial Onboarding"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-4">
                    <Switch
                      checked={stopOnReply}
                      onCheckedChange={setStopOnReply}
                    />
                    <span className="text-xs font-medium text-foreground">
                      Stop automatically on customer reply
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  {steps.map((step, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-border/70 bg-muted/25 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="font-mono text-[11px]">
                            Step {idx + 1}
                          </Badge>
                          <Label className="text-xs text-muted-foreground">
                            Delay (hours after previous):
                          </Label>
                          <Input
                            type="number"
                            min={0}
                            value={step.delay_hours}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              setSteps((prev) =>
                                prev.map((s, i) =>
                                  i === idx ? { ...s, delay_hours: val } : s
                                )
                              );
                            }}
                            className="h-7 w-20 text-xs"
                          />
                        </div>
                        {steps.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() =>
                              setSteps((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                          </Button>
                        )}
                      </div>
                      <Textarea
                        rows={2}
                        value={step.message_text}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSteps((prev) =>
                            prev.map((s, i) =>
                              i === idx ? { ...s, message_text: val } : s
                            )
                          );
                        }}
                        placeholder="Message text sent at this step..."
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setSteps((prev) => [
                        ...prev,
                        {
                          step_order: prev.length + 1,
                          delay_hours: 48,
                          message_text: '',
                        },
                      ])
                    }
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    Add Step
                  </Button>
                  <Button type="submit" size="sm" disabled={creatingDrip}>
                    {creatingDrip && (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    )}
                    Create Sequence
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            {loading ? (
              <Card className="surface-elevated rounded-2xl md:col-span-2">
                <CardContent className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading sequences...
                </CardContent>
              </Card>
            ) : campaigns.length === 0 ? (
              <Card className="surface-elevated rounded-2xl border-dashed md:col-span-2">
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                  No drip sequences yet. Create your first automated follow-up above.
                </CardContent>
              </Card>
            ) : (
              campaigns.map((c) => (
                <Card key={c.id} className="surface-elevated rounded-2xl">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <CardTitle className="text-base">{c.name}</CardTitle>
                        <CardDescription className="text-xs">
                          {(c.steps ?? []).length} steps •{' '}
                          {c.stop_on_reply ? 'Stops on reply' : 'Always completes'}
                        </CardDescription>
                      </div>
                      <Switch
                        checked={c.is_active}
                        onCheckedChange={(v) => void handleToggleDrip(c.id, v)}
                      />
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {(c.steps ?? []).map((s, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2"
                      >
                        <span className="font-semibold text-primary">
                          Step {idx + 1} (+{s.delay_hours}h):
                        </span>{' '}
                        <span className="text-muted-foreground">{s.message_text}</span>
                      </div>
                    ))}
                    <div className="pt-1 text-[11px] text-muted-foreground">
                      Active enrollments: <strong className="text-foreground">{c.active_enrollments ?? 0}</strong>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent value="links" className="mt-4 space-y-6">
          <Card className="surface-elevated rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Split className="h-4 w-4 text-primary" />
                Create Tracked Link
              </CardTitle>
              <CardDescription>
                Use <code className="rounded bg-muted px-1">/r/&lt;code&gt;</code> links in broadcasts and chats to measure clicks and boost contact lead scores (+10 per click when <code className="rounded bg-muted px-1">?cid=&lt;contactId&gt;</code> is appended).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateLink} className="grid gap-3 sm:grid-cols-3">
                <Input
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder="Label (e.g. Diwali Offer)"
                />
                <Input
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="https://example.com/offer"
                  required
                />
                <Button type="submit" disabled={creatingLink}>
                  {creatingLink ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="mr-1.5 h-4 w-4" />
                  )}
                  Generate Short Link
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-3">
            {links.map((link) => (
              <Card key={link.id} className="surface-elevated rounded-2xl">
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">
                        {link.label || 'Untitled Link'}
                      </span>
                      <Badge variant="outline" className="font-mono text-[11px] text-primary">
                        /r/{link.short_code}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      → {link.target_url}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5 rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs font-semibold tabular-nums">
                      <MousePointerClick className="h-3.5 w-3.5 text-primary" />
                      {link.clicks_count} clicks
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void copyTrackedUrl(link.short_code)}
                    >
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                      Copy
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Delete tracked link"
                      disabled={deletingLinkId === link.id}
                      onClick={() => void handleDeleteLink(link.id)}
                      className="text-muted-foreground hover:text-red-500"
                    >
                      {deletingLinkId === link.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
