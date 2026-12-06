import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';

export async function POST(req: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = await req.json().catch(() => ({}));

    const conversationId = String(body.conversation_id ?? '').trim();
    const snoozeUntilRaw = body.snoozed_until ? String(body.snoozed_until) : null;

    if (!conversationId) {
      return NextResponse.json(
        { error: 'conversation_id is required.' },
        { status: 400 }
      );
    }

    if (snoozeUntilRaw) {
      const target = new Date(snoozeUntilRaw);
      if (Number.isNaN(target.getTime()) || target.getTime() <= Date.now()) {
        return NextResponse.json(
          { error: 'snoozed_until must be a valid future timestamp.' },
          { status: 400 }
        );
      }
      const { data, error } = await ctx.supabase
        .from('conversations')
        .update({
          snoozed_until: target.toISOString(),
          status: 'pending',
          updated_at: new Date().toISOString(),
        })
        .eq('id', conversationId)
        .eq('account_id', ctx.accountId)
        .select('id, status, snoozed_until')
        .maybeSingle();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ conversation: data });
    }

    // Unsnooze
    const { data, error } = await ctx.supabase
      .from('conversations')
      .update({
        snoozed_until: null,
        status: 'open',
        updated_at: new Date().toISOString(),
      })
      .eq('id', conversationId)
      .eq('account_id', ctx.accountId)
      .select('id, status, snoozed_until')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ conversation: data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
