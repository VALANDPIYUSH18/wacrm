import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { isPlatformAdmin } from '@/lib/auth/roles';
import {
  isPlanTier,
  isSubscriptionStatus,
  resolvePeriodEnd,
} from '@/lib/billing/admin-plan';

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

/**
 * Manually update (or create) a client workspace's subscription plan tier,
 * status, and billing period end from the Superadmin panel (`/admin`).
 */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id: accountId } = await context.params;
    const body = await req.json().catch(() => ({}));

    if (!isPlanTier(body.plan_tier)) {
      return NextResponse.json(
        { error: 'Invalid plan_tier. Must be starter, growth, or scale.' },
        { status: 400 }
      );
    }
    if (!isSubscriptionStatus(body.status)) {
      return NextResponse.json(
        { error: 'Invalid subscription status.' },
        { status: 400 }
      );
    }

    const admin = getAdminClient();
    const { data: account } = await admin
      .from('accounts')
      .select('id, name')
      .eq('id', accountId)
      .maybeSingle();

    if (!account) {
      return NextResponse.json(
        { error: 'Client workspace not found.' },
        { status: 404 }
      );
    }

    const nowIso = new Date().toISOString();
    const nextPeriodEnd = resolvePeriodEnd({
      current_period_end: body.current_period_end,
      extend_days:
        body.extend_days !== undefined ? Number(body.extend_days) : undefined,
    });

    const upsertPayload: Record<string, unknown> = {
      account_id: accountId,
      plan_tier: body.plan_tier,
      status: body.status,
      updated_at: nowIso,
    };

    if (nextPeriodEnd) {
      upsertPayload.current_period_end = nextPeriodEnd;
      upsertPayload.current_period_start = nowIso;
    }

    const { data: subscription, error: subErr } = await admin
      .from('subscriptions')
      .upsert(upsertPayload, { onConflict: 'account_id' })
      .select('account_id, plan_tier, status, current_period_end')
      .single();

    if (subErr) {
      return NextResponse.json({ error: subErr.message }, { status: 500 });
    }

    // Best-effort immutable audit log entry
    try {
      const { data: actorProfile } = await admin
        .from('profiles')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();

      await admin.from('audit_logs').insert({
        account_id: accountId,
        actor_id: actorProfile?.id ?? null,
        action: 'subscription.manual_updated',
        entity_type: 'subscription',
        entity_id: accountId,
        details: {
          plan_tier: body.plan_tier,
          status: body.status,
          current_period_end: subscription.current_period_end,
          note: body.note ? String(body.note).trim() : null,
          updated_by_email: user.email,
        },
      });
    } catch {
      // Non-fatal if audit_logs table doesn't exist on older schema
    }

    return NextResponse.json({ subscription });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      { status: 500 }
    );
  }
}
