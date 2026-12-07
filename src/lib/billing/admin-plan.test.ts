import { describe, expect, it } from 'vitest';
import {
  isPlanTier,
  isSubscriptionStatus,
  resolvePeriodEnd,
} from './admin-plan';

describe('admin manual plan helpers', () => {
  it('validates plan tiers and subscription statuses', () => {
    expect(isPlanTier('starter')).toBe(true);
    expect(isPlanTier('growth')).toBe(true);
    expect(isPlanTier('scale')).toBe(true);
    expect(isPlanTier('enterprise')).toBe(false);

    expect(isSubscriptionStatus('active')).toBe(true);
    expect(isSubscriptionStatus('trialing')).toBe(true);
    expect(isSubscriptionStatus('canceled')).toBe(true);
    expect(isSubscriptionStatus('paused')).toBe(false);
  });

  it('computes period end from extend_days or ISO date', () => {
    const base = new Date('2026-12-07T00:00:00Z');
    expect(resolvePeriodEnd({ extend_days: 30 }, base)).toBe(
      '2027-01-06T00:00:00.000Z'
    );
    expect(
      resolvePeriodEnd({ current_period_end: '2027-06-01T00:00:00Z' }, base)
    ).toBe('2027-06-01T00:00:00.000Z');
    expect(resolvePeriodEnd({}, base)).toBeNull();
  });
});
