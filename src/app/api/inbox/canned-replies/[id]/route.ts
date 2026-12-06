import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { normalizeShortcut } from '@/lib/inbox/canned-replies';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('agent');
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));

    const updates: Record<string, string> = {
      updated_at: new Date().toISOString(),
    };

    if (body.shortcut !== undefined) {
      const shortcut = normalizeShortcut(String(body.shortcut));
      if (!shortcut) {
        return NextResponse.json({ error: 'Invalid shortcut.' }, { status: 400 });
      }
      updates.shortcut = shortcut;
    }
    if (body.title !== undefined) {
      const title = String(body.title).trim();
      if (!title) {
        return NextResponse.json({ error: 'Title cannot be empty.' }, { status: 400 });
      }
      updates.title = title;
    }
    if (body.content !== undefined) {
      const content = String(body.content).trim();
      if (!content) {
        return NextResponse.json({ error: 'Content cannot be empty.' }, { status: 400 });
      }
      updates.content = content;
    }
    if (body.category !== undefined) {
      updates.category = String(body.category).trim() || 'general';
    }

    const { data, error } = await ctx.supabase
      .from('canned_replies')
      .update(updates)
      .eq('id', id)
      .eq('account_id', ctx.accountId)
      .select()
      .maybeSingle();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'That shortcut is already in use.' },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: 'Canned reply not found.' }, { status: 404 });
    }

    return NextResponse.json({ reply: data });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('admin');
    const { id } = await context.params;

    const { error } = await ctx.supabase
      .from('canned_replies')
      .delete()
      .eq('id', id)
      .eq('account_id', ctx.accountId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
