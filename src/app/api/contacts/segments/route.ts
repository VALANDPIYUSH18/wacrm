import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';

export async function GET() {
  try {
    const ctx = await requireRole('viewer');
    const { data, error } = await ctx.supabase
      .from('contact_segments')
      .select('*')
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: false });

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({ segments: [], migrationPending: true });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ segments: data ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = await req.json().catch(() => ({}));
    const name = String(body.name ?? '').trim();
    const description = body.description ? String(body.description).trim() : null;
    const rules = Array.isArray(body.rules) ? body.rules : [];

    if (!name || rules.length === 0) {
      return NextResponse.json(
        { error: 'Segment name and at least one rule are required.' },
        { status: 400 }
      );
    }

    const { data, error } = await ctx.supabase
      .from('contact_segments')
      .insert({
        account_id: ctx.accountId,
        name,
        description,
        rules,
        created_by: ctx.userId,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ segment: data }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const ctx = await requireRole('admin');
    const url = new URL(req.url);
    const id = url.searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json({ error: 'id is required.' }, { status: 400 });
    }

    const { error } = await ctx.supabase
      .from('contact_segments')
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
