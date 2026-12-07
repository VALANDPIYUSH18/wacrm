import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { isPlatformAdmin } from '@/lib/auth/roles';
import { SAAS_PLANS, type PlanTier } from '@/lib/billing/plans';
import { logAuditEvent } from '@/lib/governance/service';
import { calculateCommission } from '@/lib/partners/commission';

const SUBSCRIPTION_STATUSES = [
  'trialing',
  'active',
  'past_due',
  'canceled',
  'unpaid',
  'incomplete',
] as const;

type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

async function requirePlatformAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      user: null,
      errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }

  // Enforce platform superadmin privileges to prevent multi-tenant data leak
  if (!isPlatformAdmin(user.email)) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: 'Forbidden. Platform Superadmin privileges required.' },
        { status: 403 }
      ),
    };
  }

  return { user, errorResponse: null };
}

export async function GET() {
  try {
    const { errorResponse } = await requirePlatformAdmin();
    if (errorResponse) return errorResponse;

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
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Internal server error',
    }, { status: 500 });
  }
}

/**
 * PATCH /api/admin/clients
 * Manually update a workspace's SaaS subscription plan, status, or billing period
 * (for offline/UPI/bank-transfer payments or support overrides). Platform superadmin only.
 */
export async function PATCH(req: NextRequest) {
  try {
    const { user, errorResponse } = await requirePlatformAdmin();
    if (errorResponse || !user) return errorResponse!;

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const accountId =
      typeof body.accountId === 'string' ? body.accountId.trim() : '';
    const planTier =
      typeof body.planTier === 'string' ? (body.planTier.trim() as PlanTier) : null;
    const status =
      typeof body.status === 'string'
        ? (body.status.trim() as SubscriptionStatus)
        : null;

    if (!accountId) {
      return NextResponse.json({ error: 'accountId is required' }, { status: 400 });
    }
    if (!planTier || !(planTier in SAAS_PLANS)) {
      return NextResponse.json(
        { error: 'Invalid planTier. Expected starter, growth, or scale.' },
        { status: 400 }
      );
    }
    if (!status || !SUBSCRIPTION_STATUSES.includes(status)) {
      return NextResponse.json(
        { error: 'Invalid subscription status.' },
        { status: 400 }
      );
    }

    let periodDays: number | null = null;
    if (body.periodDays !== undefined && body.periodDays !== null) {
      const parsedDays = Number(body.periodDays);
      if (
        !Number.isInteger(parsedDays) ||
        parsedDays < 0 ||
        parsedDays > 3650
      ) {
        return NextResponse.json(
          { error: 'periodDays must be an integer between 0 and 3650.' },
          { status: 400 }
        );
      }
      periodDays = parsedDays;
    }

    const admin = getAdminClient();

    const { data: account, error: accountErr } = await admin
      .from('accounts')
      .select('id, name')
      .eq('id', accountId)
      .maybeSingle();

    if (accountErr) {
      return NextResponse.json({ error: accountErr.message }, { status: 500 });
    }
    if (!account) {
      return NextResponse.json(
        { error: 'Workspace account not found' },
        { status: 404 }
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const effectiveDays =
      periodDays !== null
        ? periodDays
        : status === 'active'
          ? 30
          : status === 'trialing'
            ? 14
            : 0;

    const upsertPayload: Record<string, unknown> = {
      account_id: accountId,
      plan_tier: planTier,
      status,
      cancel_at_period_end: status === 'canceled',
      updated_at: nowIso,
    };

    if (effectiveDays > 0) {
      upsertPayload.current_period_start = nowIso;
      upsertPayload.current_period_end = new Date(
        now.getTime() + effectiveDays * 24 * 60 * 60 * 1000
      ).toISOString();
    }

    const { data: subscription, error: subErr } = await admin
      .from('subscriptions')
      .upsert(upsertPayload, { onConflict: 'account_id' })
      .select('id, account_id, plan_tier, status, current_period_end')
      .single();

    if (subErr || !subscription) {
      return NextResponse.json(
        { error: subErr?.message || 'Failed to update subscription' },
        { status: 500 }
      );
    }

    // Best-effort immutable audit log for compliance; never blocks plan changes.
    try {
      const { data: actorProfile } = await admin
        .from('profiles')
        .select('id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle();

      await logAuditEvent(admin, {
        accountId,
        actorId: actorProfile?.id ?? null,
        action: 'subscription.manual_update',
        entityType: 'subscription',
        entityId: String(subscription.id),
        details: {
          plan_tier: planTier,
          status,
          period_days: effectiveDays,
          updated_by_email: user.email ?? null,
        },
      });
    } catch (auditErr) {
      console.error('Audit log for manual subscription update failed:', auditErr);
    }

    // Best-effort partner commission accrual when activating a referred workspace.
    if (status === 'active') {
      try {
        const { data: referral } = await admin
          .from('partner_referrals')
          .select('id, partner_id')
          .eq('referred_account_id', accountId)
          .maybeSingle();

        if (referral?.partner_id) {
          const { data: partner } = await admin
            .from('partners')
            .select('id, commission_rate, status')
            .eq('id', referral.partner_id)
            .maybeSingle();

          if (partner && partner.status === 'active') {
            const { data: accCurrencyRow } = await admin
              .from('accounts')
              .select('default_currency')
              .eq('id', accountId)
              .maybeSingle();

            const currency = accCurrencyRow?.default_currency === 'USD' ? 'USD' : 'INR';
            const grossAmount =
              currency === 'USD'
                ? SAAS_PLANS[planTier].priceMonthly
                : SAAS_PLANS[planTier].priceInrMonthly;
            const rate = Number(partner.commission_rate ?? 20);
            const commissionAmount = calculateCommission(grossAmount, rate);

            await admin
              .from('partner_referrals')
              .update({ status: 'converted' })
              .eq('id', referral.id);

            if (commissionAmount > 0) {
              await admin.from('partner_commissions').insert({
                partner_id: partner.id,
                referral_id: referral.id,
                account_id: accountId,
                plan_tier: planTier,
                gross_amount: grossAmount,
                commission_rate: rate,
                commission_amount: commissionAmount,
                currency,
                status: 'approved',
              });
            }
          }
        }
      } catch {
        // Non-fatal if migration 044 has not been applied yet
      }
    }

    const planLimits = SAAS_PLANS[planTier].limits;

    return NextResponse.json({
      client: {
        id: account.id,
        plan_tier: subscription.plan_tier,
        status: subscription.status,
        current_period_end: subscription.current_period_end,
        max_seats: planLimits.maxSeats,
        max_monthly_broadcasts: planLimits.maxMonthlyBroadcasts,
      },
    });
  } catch (error) {
    console.error('Error updating client subscription:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Internal server error',
      },
      { status: 500 }
    );
  }
}
