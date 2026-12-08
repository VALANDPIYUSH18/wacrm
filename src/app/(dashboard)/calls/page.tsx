'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { VOICE_PROVIDERS, type VoiceProvider } from '@/lib/voice/providers';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatDistanceToNow } from 'date-fns';

interface VoiceCallRow {
  id: string;
  contact_id: string | null;
  provider: VoiceProvider;
  external_call_id: string | null;
  direction: 'outbound' | 'inbound';
  to_number: string;
  from_number: string | null;
  status: string;
  outcome: string | null;
  duration_seconds: number;
  recording_url: string | null;
  transcript: string | null;
  ai_summary: string | null;
  created_at: string;
  contacts?: {
    id: string;
    name: string | null;
    phone: string | null;
  } | null;
}

interface SimpleContact {
  id: string;
  name: string | null;
  phone: string | null;
}

const STATUS_BADGE: Record<string, string> = {
  queued: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  ringing: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  in_progress: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  completed: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  no_answer: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  failed: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
};

const OUTCOME_BADGE: Record<string, string> = {
  qualified: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  interested: 'bg-primary/15 text-primary border-primary/30',
  callback: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  voicemail: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  not_interested: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
};

function formatDuration(sec: number): string {
  if (!sec || sec <= 0) return '0s';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export default function CallsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [calls, setCalls] = useState<VoiceCallRow[]>([]);
  const [configured, setConfigured] = useState(false);
  const [activeProvider, setActiveProvider] = useState<VoiceProvider | null>(null);
  const [migrationPending, setMigrationPending] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Outbound modal state
  const [callModalOpen, setCallModalOpen] = useState(false);
  const [contacts, setContacts] = useState<SimpleContact[]>([]);
  const [selectedContactId, setSelectedContactId] = useState<string>('custom');
  const [toNumber, setToNumber] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [placingCall, setPlacingCall] = useState(false);

  // Transcript viewer modal
  const [detailCall, setDetailCall] = useState<VoiceCallRow | null>(null);

  const loadCalls = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetch('/api/calls?limit=100', { signal });
      const data = await res.json();
      if (signal?.aborted) return;
      setCalls(Array.isArray(data.calls) ? (data.calls as VoiceCallRow[]) : []);
      setConfigured(Boolean(data.configured));
      setActiveProvider((data.provider as VoiceProvider | null) ?? null);
      setMigrationPending(Boolean(data.migrationPending));
    } catch {
      if (!signal?.aborted) {
        toast.error('Failed to load AI voice call logs');
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        void loadCalls(controller.signal);
      }
    });
    return () => {
      controller.abort();
    };
  }, [loadCalls]);

  const openCallModal = async () => {
    setCallModalOpen(true);
    if (contacts.length === 0) {
      try {
        const res = await fetch('/api/contacts?limit=50');
        const data = await res.json();
        const rows = Array.isArray(data.contacts)
          ? data.contacts
          : Array.isArray(data)
            ? data
            : [];
        setContacts(rows as SimpleContact[]);
      } catch {
        // Non-blocking
      }
    }
  };

  const handleSelectContact = (value: string | null) => {
    const next = value ?? 'custom';
    setSelectedContactId(next);
    if (next !== 'custom') {
      const found = contacts.find((c) => c.id === next);
      if (found?.phone) setToNumber(found.phone);
    }
  };

  const handlePlaceCall = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlacingCall(true);
    try {
      const res = await fetch('/api/calls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactId: selectedContactId !== 'custom' ? selectedContactId : null,
          toNumber: toNumber.trim(),
          customPrompt: customPrompt.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not initiate AI call');
        if (data.call) {
          setCalls((prev) => [data.call as VoiceCallRow, ...prev]);
        }
        return;
      }
      toast.success('AI voice call initiated');
      setCallModalOpen(false);
      setToNumber('');
      setCustomPrompt('');
      setSelectedContactId('custom');
      await loadCalls();
    } catch {
      toast.error('Network error triggering AI call');
    } finally {
      setPlacingCall(false);
    }
  };

  const filteredCalls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return calls.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      const contactName = c.contacts?.name?.toLowerCase() ?? '';
      return (
        c.to_number.toLowerCase().includes(q) ||
        contactName.includes(q) ||
        (c.ai_summary?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [calls, search, statusFilter]);

  const stats = useMemo(() => {
    const completed = calls.filter((c) => c.status === 'completed');
    const totalDur = completed.reduce((sum, c) => sum + (c.duration_seconds || 0), 0);
    const avgDur = completed.length > 0 ? Math.round(totalDur / completed.length) : 0;
    const positive = calls.filter(
      (c) => c.outcome === 'interested' || c.outcome === 'qualified'
    ).length;
    return {
      total: calls.length,
      completed: completed.length,
      avgDur,
      positive,
    };
  }, [calls]);

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground flex items-center gap-2">
            <PhoneCall className="h-6 w-6 text-primary" />
            AI Voice Calling
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Trigger automated outbound AI calls, listen to recordings, and review AI qualification summaries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadCalls()} disabled={loading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={() => router.push('/settings?tab=voice')}>
            <Settings className="mr-1.5 h-3.5 w-3.5" />
            Voice Settings
          </Button>
          <Button size="sm" onClick={openCallModal}>
            <PhoneOutgoing className="mr-1.5 h-3.5 w-3.5" />
            Start AI Call
          </Button>
        </div>
      </div>

      {migrationPending && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          Database migration <code className="font-mono">045_ai_voice_calls.sql</code> has not been applied yet. Run it in the Supabase SQL Editor to store call logs and provider configs.
        </div>
      )}

      {!loading && !configured && !migrationPending && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                Connect Bolna AI, Vapi, Retell AI, or Twilio Voice to start placing live AI calls
              </p>
              <p className="text-xs text-muted-foreground">
                Save your provider API key and Assistant/Agent ID once, then call any CRM contact in one click.
              </p>
            </div>
            <Button size="sm" onClick={() => router.push('/settings?tab=voice')}>
              Configure Voice Provider
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Calls</span>
              <PhoneCall className="h-4 w-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-2xl">{stats.total}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Completed</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </CardDescription>
            <CardTitle className="text-2xl">{stats.completed}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Avg Duration</span>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-2xl">{formatDuration(stats.avgDur)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Interested / Qualified</span>
              <Sparkles className="h-4 w-4 text-primary" />
            </CardDescription>
            <CardTitle className="text-2xl">{stats.positive}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by phone, contact name, or AI summary..."
          />
        </div>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v ?? 'all')}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Filter status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="ringing">Ringing</SelectItem>
            <SelectItem value="queued">Queued</SelectItem>
            <SelectItem value="no_answer">No Answer</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
          </SelectContent>
        </Select>
        {activeProvider && (
          <Badge variant="outline" className="text-xs">
            Engine: {VOICE_PROVIDERS[activeProvider]?.name ?? activeProvider}
          </Badge>
        )}
      </div>

      {/* Call Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Call History</CardTitle>
          <CardDescription>
            Recent outbound and inbound AI voice calls with real-time webhook updates.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading call logs...
            </div>
          ) : filteredCalls.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No voice calls match your filter yet. Click &ldquo;Start AI Call&rdquo; to place your first AI call.
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {filteredCalls.map((call) => (
                <div
                  key={call.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-3.5"
                >
                  <div className="min-w-[220px] space-y-1">
                    <div className="flex items-center gap-2">
                      {call.direction === 'inbound' ? (
                        <PhoneIncoming className="h-4 w-4 text-sky-400" />
                      ) : (
                        <PhoneOutgoing className="h-4 w-4 text-primary" />
                      )}
                      <span className="font-medium text-sm text-foreground">
                        {call.contacts?.name || call.to_number}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {call.to_number}
                      </span>
                    </div>
                    {call.ai_summary && (
                      <p className="text-xs text-muted-foreground line-clamp-1 max-w-xl">
                        {call.ai_summary}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-[11px] uppercase">
                      {call.provider}
                    </Badge>
                    <Badge className={STATUS_BADGE[call.status] || ''}>
                      {call.status.replace(/_/g, ' ')}
                    </Badge>
                    {call.outcome && (
                      <Badge className={OUTCOME_BADGE[call.outcome] || ''}>
                        {call.outcome.replace(/_/g, ' ')}
                      </Badge>
                    )}
                    <span className="text-xs font-mono text-muted-foreground min-w-[46px] text-right">
                      {formatDuration(call.duration_seconds)}
                    </span>
                    <span className="text-xs text-muted-foreground min-w-[90px] text-right">
                      {formatDistanceToNow(new Date(call.created_at), { addSuffix: true })}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDetailCall(call)}
                      className="gap-1"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Details
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Trigger Outbound Call Modal */}
      <Dialog open={callModalOpen} onOpenChange={setCallModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start Outbound AI Voice Call</DialogTitle>
            <DialogDescription>
              Your connected AI voice agent will dial the customer, talk naturally, and post the summary + transcript back here.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePlaceCall} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Pick CRM Contact (optional)</Label>
              <Select value={selectedContactId} onValueChange={handleSelectContact}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose contact or dial custom number" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="custom">Custom phone number</SelectItem>
                  {contacts
                    .filter((c) => Boolean(c.phone))
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name || 'Unnamed'} ({c.phone})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="outbound-phone">Phone Number (E.164 or 10-digit Indian mobile)</Label>
              <Input
                id="outbound-phone"
                value={toNumber}
                onChange={(e) => setToNumber(e.target.value)}
                placeholder="+919876543210"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="outbound-goal">Custom Call Goal / Override Prompt (optional)</Label>
              <Textarea
                id="outbound-goal"
                rows={3}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="e.g. Confirm COD order #1042 and offer 10% prepaid UPI discount via WhatsApp."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCallModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={placingCall}>
                {placingCall && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Trigger AI Call
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Call Details / Transcript Modal */}
      <Dialog open={Boolean(detailCall)} onOpenChange={(open) => !open && setDetailCall(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PhoneCall className="h-4 w-4 text-primary" />
              {detailCall?.contacts?.name || detailCall?.to_number}
            </DialogTitle>
            <DialogDescription>
              Provider: {detailCall?.provider.toUpperCase()} &middot; Status:{' '}
              {detailCall?.status} &middot; Duration:{' '}
              {formatDuration(detailCall?.duration_seconds ?? 0)}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {detailCall?.recording_url && (
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <Volume2 className="h-3.5 w-3.5 text-primary" />
                  Call Recording
                </div>
                <audio controls className="w-full" src={detailCall.recording_url} />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                AI Summary
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/20 p-3 text-sm text-foreground">
                {detailCall?.ai_summary || 'No summary captured yet.'}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Full Transcript
              </div>
              <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border/60 bg-muted/20 p-3 font-mono text-xs text-muted-foreground">
                {detailCall?.transcript || 'Transcript will appear automatically once the call completes.'}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
