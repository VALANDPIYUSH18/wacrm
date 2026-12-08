import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { decrypt } from '@/lib/whatsapp/encryption';
import {
  inferCallOutcome,
  normalizeCallStatus,
  verifyVoiceWebhookSecret,
} from '@/lib/voice/providers';

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.round(value));
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.max(0, Math.round(parsed));
  }
  return null;
}

function extractTranscriptText(payload: Record<string, unknown>): string | null {
  const direct = asString(payload.transcript) ?? asString(payload.full_transcript);
  if (direct) return direct;

  const rawTranscript = payload.transcript ?? payload.messages;
  if (Array.isArray(rawTranscript)) {
    const lines = rawTranscript
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as Record<string, unknown>;
        const role = asString(rec.role) ?? asString(rec.speaker) ?? 'speaker';
        const content = asString(rec.content) ?? asString(rec.text) ?? asString(rec.message);
        return content ? `${role}: ${content}` : null;
      })
      .filter((line): line is string => Boolean(line));
    if (lines.length > 0) return lines.join('\n');
  }

  return null;
}

/**
 * POST /api/calls/webhook — Receive call status, recording, transcript & AI summary
 * from Bolna, Vapi, Retell, or Twilio.
 */
export async function POST(req: Request) {
  try {
    const reqUrl = new URL(req.url);
    const queryAccountId = reqUrl.searchParams.get('accountId')?.trim() || null;
    const queryCallId = reqUrl.searchParams.get('callId')?.trim() || null;
    const queryToken = reqUrl.searchParams.get('token')?.trim() || null;

    const contentType = req.headers.get('content-type') || '';
    const rawBody = await req.text();
    let payload: Record<string, unknown> = {};

    if (contentType.includes('application/x-www-form-urlencoded')) {
      const form = new URLSearchParams(rawBody);
      form.forEach((v, k) => {
        payload[k] = v;
      });
    } else if (rawBody.trim()) {
      try {
        const parsed = JSON.parse(rawBody) as Record<string, unknown>;
        payload = parsed ?? {};
      } catch {
        return NextResponse.json({ error: 'Invalid webhook payload' }, { status: 400 });
      }
    }

    // Vapi sometimes wraps events under `message`
    const messageObj =
      payload.message && typeof payload.message === 'object'
        ? (payload.message as Record<string, unknown>)
        : null;
    const callObj =
      (payload.call && typeof payload.call === 'object' ? (payload.call as Record<string, unknown>) : null) ??
      (messageObj?.call && typeof messageObj.call === 'object'
        ? (messageObj.call as Record<string, unknown>)
        : null);

    const metadata =
      (payload.metadata && typeof payload.metadata === 'object'
        ? (payload.metadata as Record<string, unknown>)
        : null) ??
      (payload.user_data && typeof payload.user_data === 'object'
        ? (payload.user_data as Record<string, unknown>)
        : null) ??
      (callObj?.metadata && typeof callObj.metadata === 'object'
        ? (callObj.metadata as Record<string, unknown>)
        : null);

    const crmCallId =
      queryCallId ??
      asString(metadata?.crm_call_id) ??
      asString(payload.crm_call_id);

    const externalCallId =
      asString(payload.execution_id) ??
      asString(payload.call_id) ??
      asString(payload.CallSid) ??
      asString(payload.sid) ??
      asString(callObj?.id) ??
      asString(payload.id);

    const admin = supabaseAdmin();

    // Locate the voice_calls record if it exists
    let existingCall: Record<string, unknown> | null = null;
    if (crmCallId) {
      const { data } = await admin
        .from('voice_calls')
        .select('*')
        .eq('id', crmCallId)
        .maybeSingle();
      existingCall = (data as Record<string, unknown> | null) ?? null;
    }
    if (!existingCall && externalCallId) {
      const { data } = await admin
        .from('voice_calls')
        .select('*')
        .eq('external_call_id', externalCallId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      existingCall = (data as Record<string, unknown> | null) ?? null;
    }

    const accountId =
      (existingCall?.account_id as string | undefined) ??
      queryAccountId ??
      asString(metadata?.account_id);

    if (!accountId) {
      return NextResponse.json({ error: 'Could not resolve call account' }, { status: 400 });
    }

    // Verify optional webhook secret configured by the workspace
    const { data: config } = await admin
      .from('voice_agent_configs')
      .select('provider, webhook_secret_encrypted')
      .eq('account_id', accountId)
      .maybeSingle();

    if (config?.webhook_secret_encrypted) {
      let expectedSecret = '';
      try {
        expectedSecret = decrypt(config.webhook_secret_encrypted as string);
      } catch {
        expectedSecret = '';
      }
      const headerSecret =
        req.headers.get('x-voice-webhook-secret') ||
        req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
        queryToken;

      if (!expectedSecret || !verifyVoiceWebhookSecret(expectedSecret, headerSecret)) {
        return NextResponse.json({ error: 'Invalid voice webhook secret' }, { status: 401 });
      }
    }

    const rawStatus =
      asString(payload.status) ??
      asString(payload.CallStatus) ??
      asString(payload.event) ??
      asString(messageObj?.type) ??
      asString(callObj?.status);

    const status = normalizeCallStatus(rawStatus);

    const transcript =
      extractTranscriptText(payload) ??
      (messageObj ? extractTranscriptText(messageObj) : null) ??
      asString(callObj?.transcript);

    const analysisObj =
      (payload.call_analysis && typeof payload.call_analysis === 'object'
        ? (payload.call_analysis as Record<string, unknown>)
        : null) ??
      (messageObj?.analysis && typeof messageObj.analysis === 'object'
        ? (messageObj.analysis as Record<string, unknown>)
        : null);

    const aiSummary =
      asString(payload.summary) ??
      asString(payload.ai_summary) ??
      asString(analysisObj?.call_summary) ??
      asString(analysisObj?.summary) ??
      asString(messageObj?.summary);

    const recordingUrl =
      asString(payload.recording_url) ??
      asString(payload.RecordingUrl) ??
      asString(messageObj?.recordingUrl) ??
      asString(callObj?.recordingUrl);

    const durationSeconds =
      asNumber(payload.conversation_time) ??
      asNumber(payload.duration_seconds) ??
      asNumber(payload.CallDuration) ??
      asNumber(payload.duration) ??
      asNumber(messageObj?.durationSeconds) ??
      (asNumber(payload.duration_ms) !== null
        ? Math.round((asNumber(payload.duration_ms) as number) / 1000)
        : null);

    const outcome = inferCallOutcome(
      asString(payload.outcome) ?? asString(analysisObj?.outcome),
      [aiSummary, transcript].filter(Boolean).join('\n')
    );

    const isTerminal = status === 'completed' || status === 'failed' || status === 'no_answer';

    if (existingCall) {
      const updatePatch: Record<string, unknown> = {
        status,
        ...(externalCallId && !existingCall.external_call_id ? { external_call_id: externalCallId } : {}),
        ...(durationSeconds !== null ? { duration_seconds: durationSeconds } : {}),
        ...(transcript ? { transcript } : {}),
        ...(aiSummary ? { ai_summary: aiSummary } : {}),
        ...(recordingUrl ? { recording_url: recordingUrl } : {}),
        ...(outcome ? { outcome } : {}),
        ...(isTerminal ? { ended_at: new Date().toISOString() } : {}),
      };

      await admin
        .from('voice_calls')
        .update(updatePatch)
        .eq('id', existingCall.id)
        .eq('account_id', accountId);

      const contactId = existingCall.contact_id as string | null;
      if (isTerminal && contactId && (aiSummary || outcome)) {
        try {
          const noteLines = [
            `AI Voice Call ${status}${outcome ? ` (${outcome.replace(/_/g, ' ')})` : ''}`,
            durationSeconds ? `Duration: ${durationSeconds}s` : null,
            aiSummary ? `Summary: ${aiSummary}` : null,
          ]
            .filter(Boolean)
            .join(' | ');

          await admin.from('contact_notes').insert({
            contact_id: contactId,
            account_id: accountId,
            user_id: (existingCall.initiated_by as string | null) ?? null,
            note_text: noteLines,
          });

          if (outcome === 'interested' || outcome === 'qualified') {
            const { data: contact } = await admin
              .from('contacts')
              .select('lead_score')
              .eq('id', contactId)
              .eq('account_id', accountId)
              .maybeSingle();
            if (contact) {
              const currentScore = Number(contact.lead_score ?? 0);
              const nextScore = Math.min(100, currentScore + (outcome === 'qualified' ? 15 : 10));
              await admin
                .from('contacts')
                .update({ lead_score: nextScore })
                .eq('id', contactId)
                .eq('account_id', accountId);
            }
          }
        } catch {
          // Best-effort CRM enrichment
        }
      }

      return NextResponse.json({ received: true, updatedCallId: existingCall.id, status });
    }

    // Inbound or externally initiated call matched via accountId query param
    const fromNumber =
      asString(payload.from_number) ??
      asString(payload.From) ??
      asString(callObj?.customer && typeof callObj.customer === 'object'
        ? (callObj.customer as Record<string, unknown>).number
        : null) ??
      'unknown';

    const toNumber =
      asString(payload.to_number) ??
      asString(payload.To) ??
      'inbound';

    const { data: inserted } = await admin
      .from('voice_calls')
      .insert({
        account_id: accountId,
        provider: (config?.provider as string) || 'bolna',
        external_call_id: externalCallId,
        direction: 'inbound',
        from_number: fromNumber,
        to_number: toNumber,
        status,
        outcome,
        duration_seconds: durationSeconds ?? 0,
        transcript,
        ai_summary: aiSummary,
        recording_url: recordingUrl,
        started_at: new Date().toISOString(),
        ended_at: isTerminal ? new Date().toISOString() : null,
      })
      .select('id')
      .maybeSingle();

    return NextResponse.json({ received: true, createdCallId: inserted?.id ?? null, status });
  } catch (err) {
    console.error('[calls/webhook] error:', err);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
