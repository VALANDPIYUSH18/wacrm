'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  PhoneCall,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { canEditSettings } from '@/lib/auth/roles';
import {
  VOICE_PROVIDERS,
  VOICE_PROVIDER_IDS,
  type VoiceProvider,
} from '@/lib/voice/providers';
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
import { SettingsPanelHead } from './settings-panel-head';

interface VoiceConfigData {
  account_id: string;
  provider: VoiceProvider;
  agent_or_assistant_id: string;
  caller_id_number: string | null;
  voice_language: string;
  system_prompt: string;
  auto_call_new_leads: boolean;
  auto_whatsapp_followup: boolean;
  is_active: boolean;
  has_api_key: boolean;
  has_webhook_secret: boolean;
}

const DEFAULT_PROMPT =
  'You are a polite sales and support assistant calling on behalf of our business. Confirm customer interest, answer common questions, and offer to send details on WhatsApp.';

export function VoiceConfigPanel() {
  const router = useRouter();
  const { accountId, accountRole } = useAuth();
  const canManage = accountRole ? canEditSettings(accountRole) : false;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [migrationPending, setMigrationPending] = useState(false);
  const [savedConfig, setSavedConfig] = useState<VoiceConfigData | null>(null);

  const [provider, setProvider] = useState<VoiceProvider>('bolna');
  const [agentOrAssistantId, setAgentOrAssistantId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [callerIdNumber, setCallerIdNumber] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [voiceLanguage, setVoiceLanguage] = useState('en-IN');
  const [systemPrompt, setSystemPrompt] = useState(DEFAULT_PROMPT);
  const [autoCallNewLeads, setAutoCallNewLeads] = useState(false);
  const [autoWhatsappFollowup, setAutoWhatsappFollowup] = useState(true);
  const [isActive, setIsActive] = useState(true);

  const loadConfig = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetch('/api/calls/config', { signal });
      const data = await res.json();
      if (signal?.aborted) return;
      if (data.migrationPending) {
        setMigrationPending(true);
      } else {
        setMigrationPending(false);
      }
      if (data.config) {
        const cfg = data.config as VoiceConfigData;
        setSavedConfig(cfg);
        setProvider(cfg.provider);
        setAgentOrAssistantId(cfg.agent_or_assistant_id);
        setCallerIdNumber(cfg.caller_id_number ?? '');
        setVoiceLanguage(cfg.voice_language || 'en-IN');
        setSystemPrompt(cfg.system_prompt || DEFAULT_PROMPT);
        setAutoCallNewLeads(cfg.auto_call_new_leads);
        setAutoWhatsappFollowup(cfg.auto_whatsapp_followup);
        setIsActive(cfg.is_active);
      } else {
        setSavedConfig(null);
      }
    } catch {
      if (!signal?.aborted) {
        toast.error('Failed to load AI voice settings');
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
        void loadConfig(controller.signal);
      }
    });
    return () => {
      controller.abort();
    };
  }, [loadConfig]);

  const meta = VOICE_PROVIDERS[provider];
  const webhookUrl =
    typeof window !== 'undefined' && accountId
      ? `${window.location.origin}/api/calls/webhook?accountId=${accountId}`
      : `/api/calls/webhook${accountId ? `?accountId=${accountId}` : ''}`;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    try {
      const res = await fetch('/api/calls/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          agent_or_assistant_id: agentOrAssistantId.trim(),
          api_key: apiKey.trim() || undefined,
          caller_id_number: callerIdNumber.trim() || null,
          webhook_secret: webhookSecret.trim() || undefined,
          voice_language: voiceLanguage.trim() || 'en-IN',
          system_prompt: systemPrompt.trim() || DEFAULT_PROMPT,
          auto_call_new_leads: autoCallNewLeads,
          auto_whatsapp_followup: autoWhatsappFollowup,
          is_active: isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not save voice settings');
        return;
      }
      setSavedConfig(data.config as VoiceConfigData);
      setApiKey('');
      setWebhookSecret('');
      toast.success(`${meta.name} voice configuration saved`);
    } catch {
      toast.error('Network error while saving voice settings');
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    if (!canManage || !savedConfig) return;
    setDeleting(true);
    try {
      const res = await fetch('/api/calls/config', { method: 'DELETE' });
      if (!res.ok) {
        toast.error('Failed to disconnect voice provider');
        return;
      }
      setSavedConfig(null);
      setAgentOrAssistantId('');
      setApiKey('');
      setCallerIdNumber('');
      setWebhookSecret('');
      toast.success('AI voice provider disconnected');
    } catch {
      toast.error('Failed to disconnect voice provider');
    } finally {
      setDeleting(false);
    }
  };

  const copyWebhook = async () => {
    await navigator.clipboard.writeText(webhookUrl);
    toast.success('Webhook URL copied');
  };

  return (
    <div className="space-y-6">
      <SettingsPanelHead
        title="AI Voice Calling"
        description="Connect Bolna AI, Vapi, Retell AI, or Twilio Voice to place automated AI phone calls, record transcripts, and qualify leads into WhatsApp."
      />

      {migrationPending && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          Database migration <code className="font-mono">045_ai_voice_calls.sql</code> has not been applied on Supabase yet. Run it in your Supabase SQL editor to persist AI voice configs and call logs.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {savedConfig?.is_active ? (
            <Badge className="gap-1 bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Connected: {VOICE_PROVIDERS[savedConfig.provider]?.name ?? savedConfig.provider}
            </Badge>
          ) : (
            <Badge variant="outline" className="text-muted-foreground">
              Not connected yet
            </Badge>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => router.push('/calls')}
          className="gap-1.5"
        >
          <PhoneCall className="h-3.5 w-3.5" />
          Open AI Call Logs
        </Button>
      </div>

      {loading ? (
        <Card>
          <CardContent className="flex items-center justify-center py-12 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading voice provider settings...
          </CardContent>
        </Card>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">1. Choose Voice AI Provider</CardTitle>
              <CardDescription>
                Pick the telephony &amp; voice AI engine for your region and language requirements.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {VOICE_PROVIDER_IDS.map((id) => {
                const item = VOICE_PROVIDERS[id];
                const selected = provider === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setProvider(id)}
                    className={`rounded-lg border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-primary bg-primary/10'
                        : 'border-border/70 bg-muted/20 hover:border-border hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm text-foreground">{item.name}</span>
                      {savedConfig?.provider === id && (
                        <Badge variant="secondary" className="text-[10px]">
                          Active
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{item.tagline}</p>
                    <p className="mt-2 text-[11px] text-primary/90">Best for: {item.bestFor}</p>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">2. {meta.name} Credentials</CardTitle>
                  <CardDescription>
                    API keys are encrypted with AES-256-GCM before storage.
                  </CardDescription>
                </div>
                <a
                  href={meta.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  Docs <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="voice-agent-id">{meta.idLabel}</Label>
                  <Input
                    id="voice-agent-id"
                    value={agentOrAssistantId}
                    onChange={(e) => setAgentOrAssistantId(e.target.value)}
                    placeholder={meta.idPlaceholder}
                    disabled={!canManage}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="voice-api-key">{meta.keyLabel}</Label>
                  <Input
                    id="voice-api-key"
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={
                      savedConfig?.has_api_key
                        ? 'Saved (leave blank to keep existing)'
                        : 'Enter secret API key'
                    }
                    disabled={!canManage}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="voice-caller-id">Caller ID / Phone Number ID</Label>
                  <Input
                    id="voice-caller-id"
                    value={callerIdNumber}
                    onChange={(e) => setCallerIdNumber(e.target.value)}
                    placeholder={meta.callerIdHint}
                    disabled={!canManage}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="voice-language">Primary Language</Label>
                  <Input
                    id="voice-language"
                    value={voiceLanguage}
                    onChange={(e) => setVoiceLanguage(e.target.value)}
                    placeholder="en-IN, hi-IN, en-US"
                    disabled={!canManage}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="voice-prompt">Default Voice Agent Script / Prompt</Label>
                <Textarea
                  id="voice-prompt"
                  rows={3}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  disabled={!canManage}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="voice-webhook-secret">Webhook Verification Secret (optional)</Label>
                <Input
                  id="voice-webhook-secret"
                  type="password"
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                  placeholder={
                    savedConfig?.has_webhook_secret
                      ? 'Saved (leave blank to keep existing)'
                      : 'Optional shared secret header/token'
                  }
                  disabled={!canManage}
                />
              </div>

              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-1.5">
                <div className="text-xs font-medium text-foreground">
                  Status &amp; Transcript Webhook URL
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate text-xs font-mono text-muted-foreground">
                    {webhookUrl}
                  </code>
                  <Button type="button" size="sm" variant="ghost" onClick={copyWebhook}>
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">3. Automation Behavior</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-foreground">Voice Calling Active</p>
                  <p className="text-xs text-muted-foreground">
                    Allow agents to click &ldquo;Call with AI&rdquo; from Inbox and Call Logs.
                  </p>
                </div>
                <Switch
                  checked={isActive}
                  onCheckedChange={setIsActive}
                  disabled={!canManage}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-foreground">Auto-call new high-intent leads</p>
                  <p className="text-xs text-muted-foreground">
                    Flag workspace preference for instant speed-to-lead calling workflows.
                  </p>
                </div>
                <Switch
                  checked={autoCallNewLeads}
                  onCheckedChange={setAutoCallNewLeads}
                  disabled={!canManage}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-foreground">WhatsApp follow-up after call</p>
                  <p className="text-xs text-muted-foreground">
                    Log call summaries in contact notes and boost lead score when interested.
                  </p>
                </div>
                <Switch
                  checked={autoWhatsappFollowup}
                  onCheckedChange={setAutoWhatsappFollowup}
                  disabled={!canManage}
                />
              </div>

              {canManage && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  {savedConfig ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleDisconnect}
                      disabled={deleting}
                      className="text-destructive hover:text-destructive"
                    >
                      {deleting ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="mr-2 h-4 w-4" />
                      )}
                      Disconnect
                    </Button>
                  ) : (
                    <div />
                  )}
                  <Button type="submit" disabled={saving}>
                    {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save AI Voice Settings
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </form>
      )}
    </div>
  );
}
