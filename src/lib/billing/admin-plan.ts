import { SAAS_PLANS, type PlanTier } from './plans';

export const VALID_PLAN_TIERS: readonly PlanTier[] = ['starter', 'growth', 'scale'];

export const VALID_SUBSCRIPTION_STATUSES = [
  'trialing',
  'active',
  'past_due',
  'canceled',
  'unpaid',
  'incomplete',
] as const;

export type SubscriptionStatus = (typeof VALID_SUBSCRIPTION_STATUSES)[number];

export interface ManualPlanPayload {
  plan_tier: PlanTier;
  status: SubscriptionStatus;
  current_period_end?: string | null;
  extend_days?: number;
  note?: string;
}

export function isPlanTier(value: unknown): value is PlanTier {
  return typeof value === 'string' && value in SAAS_PLANS;
}

export function isSubscriptionStatus(value: unknown): value is SubscriptionStatus {
  return (
    typeof value === 'string' &&
    (VALID_SUBSCRIPTION_STATUSES as readonly string[]).includes(value)
  );
}

export function resolvePeriodEnd(
  input: { current_period_end?: string | null; extend_days?: number },
  now: Date = new Date()
): string | null {
  if (typeof input.extend_days === 'number' && input.extend_days > 0) {
    const days = Math.min(3650, Math.round(input.extend_days));
    return new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
  }
  if (input.current_period_end) {
    const d = new Date(input.current_period_end);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString();
    }
  }
  return null;
}
