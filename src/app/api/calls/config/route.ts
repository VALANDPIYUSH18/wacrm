import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import { encrypt } from '@/lib/whatsapp/encryption';
import { isValidVoiceProvider } from '@/lib/voice/providers';

function isMissingTableError(error: { code?: string } | null): boolean {
  return Boolean(error && (error.code === '42P01' || error.code === 'PGRST205'));
}

function sanitizeConfig(row: Record<string, unknown> | null) {
  if (!row) return null;
  return {
    id: row.id,
    account_id: row.account_id,
    provider: row.provider,
    agent_or_assistant_id: row.agent_or_assistant_id,
    caller_id_number: row.caller_id_number ?? null,
    voice_language: row.voice_language ?? 'en-IN',
    system_prompt: row.system_prompt ?? '',
    auto_call_new_leads: Boolean(row.auto_call_new_leads),
    auto_whatsapp_followup: row.auto_whatsapp_followup !== false,
    is_active: row.is_active !== false,
    has_api_key: Boolean(row.api_key_encrypted),
    has_webhook_secret: Boolean(row.webhook_secret_encrypted),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * GET /api/calls/config — Get current workspace AI voice config (viewer+).
 */
export async function GET() {
  try {
    const { supabase, accountId } = await getCurrentAccount();
    const { data, error } = await supabase
      .from('voice_agent_configs')
      .select('*')
      .eq('account_id', accountId)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({ config: null, migrationPending: true });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ config: sanitizeConfig(data as Record<string, unknown> | null) });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * POST /api/calls/config — Create or update AI voice provider config (admin+).
 */
export async function POST(req: Request) {
  try {
    const { supabase, accountId } = await requireRole('admin');
    const body = (await req.json().catch(() => null)) as {
      provider?: string;
      api_key?: string;
      agent_or_assistant_id?: string;
      caller_id_number?: string | null;
      webhook_secret?: string | null;
      voice_language?: string;
      system_prompt?: string;
      auto_call_new_leads?: boolean;
      auto_whatsapp_followup?: boolean;
      is_active?: boolean;
    } | null;

    if (!body || !isValidVoiceProvider(body.provider)) {
      return NextResponse.json(
        { error: 'provider must be one of bolna, vapi, retell, or twilio' },
        { status: 400 }
      );
    }

    const agentId = body.agent_or_assistant_id?.trim() || '';
    if (!agentId) {
      return NextResponse.json(
        { error: 'agent_or_assistant_id is required' },
        { status: 400 }
      );
    }

    const { data: existing, error: existingErr } = await supabase
      .from('voice_agent_configs')
      .select('id, api_key_encrypted, webhook_secret_encrypted')
      .eq('account_id', accountId)
      .maybeSingle();

    if (existingErr) {
      if (isMissingTableError(existingErr)) {
        return NextResponse.json(
          { error: 'AI Voice Calling migration (045_ai_voice_calls.sql) has not been applied yet', migrationPending: true },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: existingErr.message }, { status: 500 });
    }

    const rawKey = body.api_key?.trim() || '';
    if (!rawKey && !existing?.api_key_encrypted) {
      return NextResponse.json(
        { error: 'api_key is required when connecting a voice provider' },
        { status: 400 }
      );
    }

    const encryptedApiKey = rawKey
      ? encrypt(rawKey)
      : (existing!.api_key_encrypted as string);

    const rawWebhookSecret = body.webhook_secret?.trim();
    const encryptedWebhookSecret =
      rawWebhookSecret && rawWebhookSecret.length > 0
        ? encrypt(rawWebhookSecret)
        : body.webhook_secret === ''
          ? null
          : ((existing?.webhook_secret_encrypted as string | null | undefined) ?? null);

    const payload = {
      account_id: accountId,
      provider: body.provider,
      api_key_encrypted: encryptedApiKey,
      agent_or_assistant_id: agentId,
      caller_id_number: body.caller_id_number?.trim() || null,
      webhook_secret_encrypted: encryptedWebhookSecret,
      voice_language: body.voice_language?.trim() || 'en-IN',
      system_prompt:
        body.system_prompt?.trim() ||
        'You are a polite sales and support assistant calling on behalf of our business. Confirm customer interest, answer common questions, and offer to send details on WhatsApp.',
      auto_call_new_leads: Boolean(body.auto_call_new_leads),
      auto_whatsapp_followup: body.auto_whatsapp_followup !== false,
      is_active: body.is_active !== false,
    };

    const { data, error } = await supabase
      .from('voice_agent_configs')
      .upsert(payload, { onConflict: 'account_id' })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ config: sanitizeConfig(data as Record<string, unknown>) });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * DELETE /api/calls/config — Disconnect AI voice provider (admin+).
 */
export async function DELETE() {
  try {
    const { supabase, accountId } = await requireRole('admin');
    const { error } = await supabase
      .from('voice_agent_configs')
      .delete()
      .eq('account_id', accountId);

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({ deleted: true, migrationPending: true });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
