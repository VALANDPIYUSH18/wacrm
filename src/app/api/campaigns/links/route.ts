import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { generateShortCode, isValidHttpUrl } from '@/lib/marketing/campaigns';

export async function GET() {
  try {
    const ctx = await requireRole('viewer');
    const { data, error } = await ctx.supabase
      .from('tracked_links')
      .select('*')
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: false });

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({ links: [], migrationPending: true });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ links: data ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = await req.json().catch(() => ({}));

    const targetUrl = String(body.target_url ?? '').trim();
    const label = body.label ? String(body.label).trim() : null;

    if (!isValidHttpUrl(targetUrl)) {
      return NextResponse.json(
        { error: 'Please provide a valid http(s) URL.' },
        { status: 400 }
      );
    }

    const shortCode = generateShortCode(7);
    const { data, error } = await ctx.supabase
      .from('tracked_links')
      .insert({
        account_id: ctx.accountId,
        short_code: shortCode,
        target_url: targetUrl,
        label,
        created_by: ctx.userId,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ link: data }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
