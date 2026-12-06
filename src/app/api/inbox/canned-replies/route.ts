import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { normalizeShortcut } from '@/lib/inbox/canned-replies';

export async function GET() {
  try {
    const ctx = await requireRole('viewer');
    const { data, error } = await ctx.supabase
      .from('canned_replies')
      .select('*')
      .eq('account_id', ctx.accountId)
      .order('shortcut', { ascending: true });

    if (error) {
      // Graceful fallback if migration 040 hasn't been applied yet
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({ replies: [], migrationPending: true });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ replies: data ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = await req.json().catch(() => ({}));

    const shortcut = normalizeShortcut(String(body.shortcut ?? ''));
    const title = String(body.title ?? '').trim();
    const content = String(body.content ?? '').trim();
    const category = String(body.category ?? 'general').trim() || 'general';

    if (!shortcut) {
      return NextResponse.json(
        { error: 'Shortcut is required (letters, numbers, hyphens, underscores).' },
        { status: 400 }
      );
    }
    if (!title || !content) {
      return NextResponse.json(
        { error: 'Title and message content are required.' },
        { status: 400 }
      );
    }

    const { data, error } = await ctx.supabase
      .from('canned_replies')
      .insert({
        account_id: ctx.accountId,
        shortcut,
        title,
        content,
        category,
        created_by: ctx.userId,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { error: `A canned reply with /${shortcut} already exists.` },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ reply: data }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
