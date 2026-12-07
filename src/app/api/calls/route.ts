import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import { decrypt } from '@/lib/whatsapp/encryption';
import {
  buildOutboundProviderRequest,
  extractExternalCallId,
  isValidVoiceProvider,
  normalizeE164Phone,
  type VoiceProvider,
} from '@/lib/voice/providers';

function isMissingTableError(error: { code?: string } | null): boolean {
  return Boolean(error && (error.code === '42P01' || error.code === 'PGRST205'));
}

/**
 * GET /api/calls — List AI voice calls and provider readiness (viewer+).
 */
export async function GET(req: Request) {
  try {
    const { supabase, accountId } = await getCurrentAccount();
    const url = new URL(req.url);
    const contactId = url.searchParams.get('contactId')?.trim();
    const rawLimit = Number(url.searchParams.get('limit') || '50');
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;

    const [callsRes, configRes] = await Promise.all([
      (() => {
        let query = supabase
          .from('voice_calls')
          .select('*, contacts(id, name, phone)')
          .eq('account_id', accountId)
          .order('created_at', { ascending: false })
          .limit(limit);
        if (contactId) {
          query = query.eq('contact_id', contactId);
        }
        return query;
      })(),
      supabase
        .from('voice_agent_configs')
        .select('provider, is_active, caller_id_number, voice_language')
        .eq('account_id', accountId)
        .maybeSingle(),
    ]);

    if (callsRes.error) {
      if (isMissingTableError(callsRes.error)) {
        return NextResponse.json({
          calls: [],
          configured: false,
          migrationPending: true,
        });
      }
      return NextResponse.json({ error: callsRes.error.message }, { status: 500 });
    }

    const configData = configRes.error ? null : configRes.data;

    return NextResponse.json({
      calls: callsRes.data ?? [],
      configured: Boolean(configData && configData.is_active),
      provider: configData?.provider ?? null,
      caller_id_number: configData?.caller_id_number ?? null,
      voice_language: configData?.voice_language ?? null,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * POST /api/calls — Initiate an outbound AI voice call (agent+).
 */
export async function POST(req: Request) {
  try {
    const { supabase, accountId, userId } = await requireRole('agent');
    const body = (await req.json().catch(() => null)) as {
      contactId?: string | null;
      conversationId?: string | null;
      toNumber?: string | null;
      customPrompt?: string | null;
    } | null;

    if (!body) {
      return NextResponse.json({ error: 'Request body is required' }, { status: 400 });
    }

    const { data: config, error: configErr } = await supabase
      .from('voice_agent_configs')
      .select('*')
      .eq('account_id', accountId)
      .maybeSingle();

    if (configErr) {
      if (isMissingTableError(configErr)) {
        return NextResponse.json(
          { error: 'AI Voice Calling migration (045_ai_voice_calls.sql) has not been applied yet', migrationPending: true },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: configErr.message }, { status: 500 });
    }

    if (!config || !config.is_active || !isValidVoiceProvider(config.provider)) {
      return NextResponse.json(
        { error: 'AI Voice provider is not active. Configure one under Settings -> AI Voice Calling.' },
        { status: 400 }
      );
    }

    let contactName: string | null = null;
    let resolvedPhone = body.toNumber?.trim() || '';
    const contactId = body.contactId?.trim() || null;

    if (contactId) {
      const { data: contact } = await supabase
        .from('contacts')
        .select('id, name, phone')
        .eq('id', contactId)
        .eq('account_id', accountId)
        .maybeSingle();

      if (contact) {
        contactName = contact.name || null;
        if (!resolvedPhone && contact.phone) {
          resolvedPhone = contact.phone;
        }
      }
    }

    const toNumber = normalizeE164Phone(resolvedPhone);
    const digitsCount = toNumber.replace(/\D/g, '').length;
    if (!toNumber || digitsCount < 8) {
      return NextResponse.json(
        { error: 'A valid destination phone number (at least 8 digits) is required' },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const { data: createdCall, error: insertErr } = await supabase
      .from('voice_calls')
      .insert({
        account_id: accountId,
        contact_id: contactId,
        conversation_id: body.conversationId?.trim() || null,
        initiated_by: userId,
        provider: config.provider,
        direction: 'outbound',
        to_number: toNumber,
        from_number: config.caller_id_number || null,
        status: 'queued',
        started_at: nowIso,
        metadata: {
          contact_name: contactName,
          custom_prompt: body.customPrompt?.trim() || null,
        },
      })
      .select('*, contacts(id, name, phone)')
      .single();

    if (insertErr || !createdCall) {
      return NextResponse.json(
        { error: insertErr?.message || 'Failed to record voice call' },
        { status: 500 }
      );
    }

    let apiKey: string;
    let webhookSecret: string | null = null;
    try {
      apiKey = decrypt(config.api_key_encrypted as string);
      if (config.webhook_secret_encrypted) {
        webhookSecret = decrypt(config.webhook_secret_encrypted as string);
      }
    } catch {
      await supabase
        .from('voice_calls')
        .update({
          status: 'failed',
          ended_at: new Date().toISOString(),
          ai_summary: 'Failed to decrypt stored voice provider API key.',
        })
        .eq('id', createdCall.id);

      return NextResponse.json(
        { error: 'Stored provider API key could not be decrypted. Re-save it in Settings.' },
        { status: 500 }
      );
    }

    const origin = new URL(req.url).origin;
    const webhookParams = new URLSearchParams({
      accountId,
      callId: createdCall.id as string,
    });
    if (webhookSecret) {
      webhookParams.set('token', webhookSecret);
    }
    const webhookUrl = `${origin}/api/calls/webhook?${webhookParams.toString()}`;

    const providerReq = buildOutboundProviderRequest({
      provider: config.provider as VoiceProvider,
      apiKey,
      agentOrAssistantId: config.agent_or_assistant_id as string,
      toNumber,
      callerIdNumber: (config.caller_id_number as string | null) ?? null,
      systemPrompt: body.customPrompt?.trim() || (config.system_prompt as string | null),
      voiceLanguage: (config.voice_language as string | null) ?? 'en-IN',
      webhookUrl,
      metadata: {
        crm_call_id: createdCall.id,
        account_id: accountId,
        contact_id: contactId,
        contact_name: contactName,
      },
    });

    try {
      const providerRes = await fetch(providerReq.url, {
        method: providerReq.method,
        headers: providerReq.headers,
        body: providerReq.bodyString,
        signal: AbortSignal.timeout(15000),
      });

      const rawText = await providerRes.text();
      let parsedJson: Record<string, unknown> | null = null;
      try {
        parsedJson = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsedJson = null;
      }

      if (!providerRes.ok) {
        const providerMsg =
          (typeof parsedJson?.message === 'string' && parsedJson.message) ||
          (typeof parsedJson?.error === 'string' && parsedJson.error) ||
          rawText.slice(0, 240) ||
          `Provider returned HTTP ${providerRes.status}`;

        const { data: failedCall } = await supabase
          .from('voice_calls')
          .update({
            status: 'failed',
            ended_at: new Date().toISOString(),
            ai_summary: providerMsg,
          })
          .eq('id', createdCall.id)
          .select('*, contacts(id, name, phone)')
          .single();

        return NextResponse.json(
          { error: `Voice provider error: ${providerMsg}`, call: failedCall ?? createdCall },
          { status: 502 }
        );
      }

      const externalId = extractExternalCallId(config.provider as VoiceProvider, parsedJson);
      const { data: updatedCall } = await supabase
        .from('voice_calls')
        .update({
          status: 'ringing',
          external_call_id: externalId,
        })
        .eq('id', createdCall.id)
        .select('*, contacts(id, name, phone)')
        .single();

      if (contactId) {
        try {
          await supabase.from('contact_notes').insert({
            contact_id: contactId,
            account_id: accountId,
            user_id: userId,
            note_text: `AI Voice Call (${config.provider}) initiated to ${toNumber}.`,
          });
        } catch {
          // Best-effort timeline note; call already succeeded
        }
      }

      return NextResponse.json({ call: updatedCall ?? createdCall }, { status: 201 });
    } catch (networkErr) {
      const msg = networkErr instanceof Error ? networkErr.message : 'Network error calling voice provider';
      const { data: failedCall } = await supabase
        .from('voice_calls')
        .update({
          status: 'failed',
          ended_at: new Date().toISOString(),
          ai_summary: msg,
        })
        .eq('id', createdCall.id)
        .select('*, contacts(id, name, phone)')
        .single();

      return NextResponse.json(
        { error: `Could not reach voice provider: ${msg}`, call: failedCall ?? createdCall },
        { status: 502 }
      );
    }
  } catch (err) {
    return toErrorResponse(err);
  }
}
