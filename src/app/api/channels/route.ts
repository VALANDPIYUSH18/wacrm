import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import { encrypt } from '@/lib/whatsapp/encryption';

/**
 * GET /api/channels — List connected Instagram & Messenger channels (viewer+).
 */
export async function GET() {
  try {
    const { supabase, accountId } = await getCurrentAccount();
    const { data, error } = await supabase
      .from('social_channels')
      .select(
        'id, channel, external_account_id, page_id, handle_or_name, webhook_subscribed, ai_autoreply_enabled, capture_whatsapp_enabled, created_at, updated_at'
      )
      .eq('account_id', accountId);

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({ channels: [], migrationPending: true });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ channels: data ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * POST /api/channels — Connect or update Instagram / Messenger channel (admin+).
 */
export async function POST(req: Request) {
  try {
    const { supabase, accountId } = await requireRole('admin');
    const body = (await req.json().catch(() => null)) as {
      channel?: 'instagram' | 'messenger';
      external_account_id?: string;
      page_id?: string | null;
      handle_or_name?: string | null;
      access_token?: string;
      ai_autoreply_enabled?: boolean;
      capture_whatsapp_enabled?: boolean;
    } | null;

    if (!body || (body.channel !== 'instagram' && body.channel !== 'messenger')) {
      return NextResponse.json(
        { error: 'channel must be "instagram" or "messenger"' },
        { status: 400 }
      );
    }
    const externalId = body.external_account_id?.trim() || '';
    if (!externalId) {
      return NextResponse.json(
        { error: 'external_account_id is required' },
        { status: 400 }
      );
    }

    const { data: existing } = await supabase
      .from('social_channels')
      .select('id, access_token_encrypted')
      .eq('account_id', accountId)
      .eq('channel', body.channel)
      .maybeSingle();

    const rawToken = body.access_token?.trim() || '';
    if (!rawToken && !existing?.access_token_encrypted) {
      return NextResponse.json(
        { error: 'access_token is required on initial connect' },
        { status: 400 }
      );
    }

    const encryptedToken = rawToken
      ? encrypt(rawToken)
      : (existing!.access_token_encrypted as string);

    const { data, error } = await supabase
      .from('social_channels')
      .upsert(
        {
          account_id: accountId,
          channel: body.channel,
          external_account_id: externalId,
          page_id: body.page_id?.trim() || null,
          handle_or_name: body.handle_or_name?.trim() || null,
          access_token_encrypted: encryptedToken,
          ai_autoreply_enabled: body.ai_autoreply_enabled ?? true,
          capture_whatsapp_enabled: body.capture_whatsapp_enabled ?? true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'account_id,channel' }
      )
      .select(
        'id, channel, external_account_id, page_id, handle_or_name, webhook_subscribed, ai_autoreply_enabled, capture_whatsapp_enabled, updated_at'
      )
      .single();

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json(
          { error: 'Run migration 042_omnichannel_ig_messenger.sql first.' },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ channel: data });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * DELETE /api/channels?channel=instagram|messenger — Disconnect channel (admin+).
 */
export async function DELETE(req: Request) {
  try {
    const { supabase, accountId } = await requireRole('admin');
    const url = new URL(req.url);
    const channel = url.searchParams.get('channel');
    if (channel !== 'instagram' && channel !== 'messenger') {
      return NextResponse.json({ error: 'Invalid channel' }, { status: 400 });
    }

    const { error } = await supabase
      .from('social_channels')
      .delete()
      .eq('account_id', accountId)
      .eq('channel', channel);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
