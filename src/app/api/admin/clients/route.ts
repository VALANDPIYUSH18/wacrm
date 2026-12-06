import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { isPlatformAdmin } from '@/lib/auth/roles';
import { SAAS_PLANS, type PlanTier } from '@/lib/billing/plans';

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Enforce platform superadmin privileges to prevent multi-tenant data leak
    if (!isPlatformAdmin(user.email)) {
      return NextResponse.json(
        { error: 'Forbidden. Platform Superadmin privileges required.' },
        { status: 403 }
      );
    }

    const admin = getAdminClient();

    // 1. Fetch all accounts / clients
    const { data: accounts, error: accErr } = await admin
      .from('accounts')
      .select('id, name, created_at, owner_user_id')
      .order('created_at', { ascending: false });

    if (accErr) {
      return NextResponse.json({ error: accErr.message }, { status: 500 });
    }

    // 2. Fetch all profiles for member count
    const { data: profiles } = await admin
      .from('profiles')
      .select('id, account_id, full_name, email');

    // 3. Fetch WhatsApp connection status
    const { data: waConfigs } = await admin
      .from('whatsapp_config')
      .select('account_id, phone_number_id, waba_id, registered_at');

    // 4. Fetch subscriptions
    const { data: subscriptions } = await admin
      .from('subscriptions')
      .select('account_id, plan_tier, status, current_period_end');

    // 5. Fetch lightweight 30-day usage counts for quota bars
    const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const [{ data: contactsRows }, { data: convRows }, { data: broadcastsRows }] =
      await Promise.all([
        admin.from('contacts').select('account_id'),
        admin.from('conversations').select('account_id'),
        admin
          .from('broadcasts')
          .select('account_id, sent_count')
          .gte('created_at', since30d),
      ]);

    const countByAccount = (rows: { account_id: string }[] | null) => {
      const map = new Map<string, number>();
      for (const r of rows ?? []) {
        map.set(r.account_id, (map.get(r.account_id) ?? 0) + 1);
      }
      return map;
    };

    const contactsCountMap = countByAccount(contactsRows);
    const convCountMap = countByAccount(convRows);
    const broadcasts30dMap = new Map<string, number>();
    for (const b of broadcastsRows ?? []) {
      const sent = typeof b.sent_count === 'number' ? b.sent_count : 0;
      broadcasts30dMap.set(
        b.account_id,
        (broadcasts30dMap.get(b.account_id) ?? 0) + sent
      );
    }

    // 6. Aggregate data per client
    const clients = (accounts || []).map((acc) => {
      const members = (profiles || []).filter((p) => p.account_id === acc.id);
      const waConfig = (waConfigs || []).find((w) => w.account_id === acc.id);
      const sub = (subscriptions || []).find((s) => s.account_id === acc.id);
      const tier = (
        sub?.plan_tier && sub.plan_tier in SAAS_PLANS ? sub.plan_tier : 'starter'
      ) as PlanTier;
      const planLimits = SAAS_PLANS[tier].limits;

      return {
        id: acc.id,
        name: acc.name,
        created_at: acc.created_at,
        owner_user_id: acc.owner_user_id,
        member_count: members.length,
        whatsapp_connected: !!waConfig?.phone_number_id,
        phone_number_id: waConfig?.phone_number_id || null,
        plan_tier: tier,
        subscription_status: sub?.status || 'trialing',
        current_period_end: sub?.current_period_end || null,
        usage: {
          contacts: contactsCountMap.get(acc.id) ?? 0,
          conversations: convCountMap.get(acc.id) ?? 0,
          broadcasts_30d: broadcasts30dMap.get(acc.id) ?? 0,
          max_seats: planLimits.maxSeats,
          max_monthly_broadcasts: planLimits.maxMonthlyBroadcasts,
        },
      };
    });

    return NextResponse.json({ clients });
  } catch (error) {
    console.error('Error fetching admin client list:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Internal server error',
      },
      { status: 500 }
    );
  }
}
