import type { SupabaseClient } from '@supabase/supabase-js';
import { SAAS_PLANS, type PlanTier } from '@/lib/billing/plans';

export interface SubscriptionEntitlementSummary {
  planTier: PlanTier;
  status: string;
  isTrialExpired: boolean;
  isSubscriptionInactive: boolean;
  maxSeats: number;
  maxMonthlyBroadcasts: number;
  hasAutomations: boolean;
  hasAiReplies: boolean;
}

export interface AccountEntitlements extends SubscriptionEntitlementSummary {
  currentSeats: number;
  canInviteSeat: boolean;
  currentMonthlyBroadcasts: number;
  canSendBroadcast: boolean;
}

/**
 * Lightweight subscription & feature-gate check (reads only `subscriptions`).
 * Use when checking feature flags (automations, flows, AI) without counting
 * seats or monthly broadcasts.
 */
export async function getSubscriptionStatus(
  supabase: SupabaseClient,
  accountId: string
): Promise<SubscriptionEntitlementSummary> {
  const { data: sub } = await supabase
    .from('subscriptions')
    .select('plan_tier, status, current_period_end')
    .eq('account_id', accountId)
    .maybeSingle();

  const planTier =
    sub?.plan_tier && sub.plan_tier in SAAS_PLANS
      ? (sub.plan_tier as PlanTier)
      : 'starter';
  const plan = SAAS_PLANS[planTier];
  const status = sub?.status || 'trialing';

  let isTrialExpired = false;
  if (status === 'trialing' && sub?.current_period_end) {
    isTrialExpired = new Date(sub.current_period_end).getTime() < Date.now();
  }

  const isSubscriptionInactive = status === 'canceled' || status === 'unpaid';
  const blocked = isTrialExpired || isSubscriptionInactive;

  return {
    planTier,
    status,
    isTrialExpired,
    isSubscriptionInactive,
    maxSeats: plan.limits.maxSeats,
    maxMonthlyBroadcasts: plan.limits.maxMonthlyBroadcasts,
    hasAutomations: !blocked && plan.limits.hasAutomations,
    hasAiReplies: !blocked && plan.limits.hasAiReplies,
  };
}

/**
 * Get subscription and entitlement status for an account.
 * Defaults to 'starter' plan in trial mode if no subscription row exists yet.
 */
export async function getAccountEntitlements(
  supabase: SupabaseClient,
  accountId: string
): Promise<AccountEntitlements> {
  const summary = await getSubscriptionStatus(supabase, accountId);
  const blocked = summary.isTrialExpired || summary.isSubscriptionInactive;

  // Count current accepted seats (profiles linked to this account)
  const { count: memberCount } = await supabase
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('account_id', accountId);

  // Count active pending invitations that also reserve a seat
  const { count: inviteCount } = await supabase
    .from('account_invitations')
    .select('id', { count: 'exact', head: true })
    .eq('account_id', accountId)
    .is('accepted_at', null)
    .gt('expires_at', new Date().toISOString());

  const currentSeats = (memberCount || 0) + (inviteCount || 0);
  const canInviteSeat = !blocked && currentSeats < summary.maxSeats;

  // Count broadcasts sent in current 30-day window
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const { count: broadcastCount } = await supabase
    .from('broadcasts')
    .select('id', { count: 'exact', head: true })
    .eq('account_id', accountId)
    .gte('created_at', startOfMonth.toISOString());

  const currentMonthlyBroadcasts = broadcastCount || 0;
  const canSendBroadcast =
    !blocked && currentMonthlyBroadcasts < summary.maxMonthlyBroadcasts;

  return {
    ...summary,
    currentSeats,
    canInviteSeat,
    currentMonthlyBroadcasts,
    canSendBroadcast,
  };
}
