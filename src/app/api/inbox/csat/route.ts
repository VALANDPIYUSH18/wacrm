import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { summarizeCsat } from '@/lib/inbox/csat';
import { sendMessageToConversation } from '@/lib/whatsapp/send-message';
import { defaultRoutingSettings } from '@/lib/inbox/routing';

export async function GET() {
  try {
    const ctx = await requireRole('viewer');
    const { data, error } = await ctx.supabase
      .from('csat_responses')
      .select('id, conversation_id, contact_id, agent_user_id, rating, feedback, created_at')
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({
          summary: summarizeCsat([]),
          responses: [],
          migrationPending: true,
        });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = data ?? [];
    return NextResponse.json({
      summary: summarizeCsat(rows.map((r) => r.rating)),
      responses: rows,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * Trigger a CSAT survey message on a newly closed conversation if CSAT is enabled
 * for the account and a survey hasn't already been sent recently.
 */
export async function POST(req: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = await req.json().catch(() => ({}));
    const conversationId = String(body.conversation_id ?? '').trim();
    if (!conversationId) {
      return NextResponse.json({ error: 'conversation_id is required' }, { status: 400 });
    }

    const { data: settingsRow, error: settingsErr } = await ctx.supabase
      .from('routing_settings')
      .select('csat_enabled, csat_prompt')
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (settingsErr && (settingsErr.code === '42P01' || settingsErr.code === 'PGRST205')) {
      return NextResponse.json({ skipped: true, reason: 'migration_pending' });
    }

    if (!settingsRow?.csat_enabled) {
      return NextResponse.json({ skipped: true, reason: 'csat_disabled' });
    }

    const { data: conv } = await ctx.supabase
      .from('conversations')
      .select('id, csat_sent_at')
      .eq('id', conversationId)
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (!conv) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    }

    // Avoid spamming CSAT if one was sent within the last 24h
    if (conv.csat_sent_at) {
      const hoursSince =
        (Date.now() - new Date(conv.csat_sent_at).getTime()) / (1000 * 60 * 60);
      if (hoursSince < 24) {
        return NextResponse.json({ skipped: true, reason: 'recently_sent' });
      }
    }

    const prompt =
      settingsRow.csat_prompt?.trim() || defaultRoutingSettings(ctx.accountId).csat_prompt;

    await sendMessageToConversation(ctx.supabase, ctx.accountId, {
      conversationId,
      messageType: 'text',
      contentText: prompt,
    });

    await ctx.supabase
      .from('conversations')
      .update({
        csat_sent_at: new Date().toISOString(),
        csat_awaiting: true,
      })
      .eq('id', conversationId)
      .eq('account_id', ctx.accountId);

    return NextResponse.json({ sent: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
