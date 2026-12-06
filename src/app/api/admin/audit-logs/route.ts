import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { isPlatformAdmin } from '@/lib/auth/roles';

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function GET(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!isPlatformAdmin(user.email)) {
      return NextResponse.json(
        { error: 'Forbidden. Platform Superadmin privileges required.' },
        { status: 403 }
      );
    }

    const url = new URL(req.url);
    const accountId = url.searchParams.get('accountId')?.trim() || '';
    const queryText = url.searchParams.get('q')?.trim().toLowerCase() || '';

    const admin = getAdminClient();
    let q = admin
      .from('audit_logs')
      .select('id, account_id, actor_id, action, entity_type, entity_id, details, ip_address, created_at')
      .order('created_at', { ascending: false })
      .limit(100);

    if (accountId) {
      q = q.eq('account_id', accountId);
    }

    const { data: logs, error } = await q;
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({ logs: [] });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const [{ data: accounts }, { data: profiles }] = await Promise.all([
      admin.from('accounts').select('id, name'),
      admin.from('profiles').select('id, full_name, email'),
    ]);

    const accountNames = new Map((accounts ?? []).map((a) => [a.id, a.name]));
    const actorNames = new Map(
      (profiles ?? []).map((p) => [p.id, p.full_name || p.email || p.id])
    );

    let enriched = (logs ?? []).map((row) => ({
      ...row,
      account_name: accountNames.get(row.account_id) ?? row.account_id,
      actor_name: row.actor_id ? actorNames.get(row.actor_id) ?? row.actor_id : 'System',
    }));

    if (queryText) {
      enriched = enriched.filter(
        (r) =>
          r.action.toLowerCase().includes(queryText) ||
          r.entity_type.toLowerCase().includes(queryText) ||
          r.account_name.toLowerCase().includes(queryText) ||
          r.actor_name.toLowerCase().includes(queryText)
      );
    }

    return NextResponse.json({ logs: enriched });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      { status: 500 }
    );
  }
}
