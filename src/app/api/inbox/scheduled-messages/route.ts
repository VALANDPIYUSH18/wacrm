import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';

export async function GET(req: Request) {
  try {
    const ctx = await requireRole('viewer');
    const url = new URL(req.url);
    const conversationId = url.searchParams.get('conversationId')?.trim() || '';

    let q = ctx.supabase
      .from('scheduled_messages')
      .select('*')
      .eq('account_id', ctx.accountId)
      .eq('status', 'pending')
      .order('scheduled_for', { ascending: true });

    if (conversationId) {
      q = q.eq('conversation_id', conversationId);
    }

    const { data, error } = await q;
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({ messages: [], migrationPending: true });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ messages: data ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = await req.json().catch(() => ({}));

    const conversationId = String(body.conversation_id ?? '').trim();
    const contentText = String(body.content_text ?? '').trim();
    const scheduledForRaw = String(body.scheduled_for ?? '').trim();

    if (!conversationId || !contentText || !scheduledForRaw) {
      return NextResponse.json(
        { error: 'conversation_id, content_text, and scheduled_for are required.' },
        { status: 400 }
      );
    }

    const scheduledDate = new Date(scheduledForRaw);
    if (Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now()) {
      return NextResponse.json(
        { error: 'scheduled_for must be a valid future timestamp.' },
        { status: 400 }
      );
    }

    const { data: conv } = await ctx.supabase
      .from('conversations')
      .select('id, contact_id')
      .eq('id', conversationId)
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (!conv) {
      return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
    }

    const { data, error } = await ctx.supabase
      .from('scheduled_messages')
      .insert({
        account_id: ctx.accountId,
        conversation_id: conv.id,
        contact_id: conv.contact_id,
        created_by: ctx.userId,
        content_text: contentText,
        scheduled_for: scheduledDate.toISOString(),
        status: 'pending',
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ message: data }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const ctx = await requireRole('agent');
    const url = new URL(req.url);
    const id = url.searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json({ error: 'id is required.' }, { status: 400 });
    }

    const { error } = await ctx.supabase
      .from('scheduled_messages')
      .update({ status: 'cancelled' })
      .eq('id', id)
      .eq('account_id', ctx.accountId)
      .eq('status', 'pending');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
