export type PayoutMethod = 'upi' | 'bank_transfer' | 'paypal';
export type PartnerStatus = 'pending' | 'active' | 'paused';
export type CommissionStatus = 'pending' | 'approved' | 'paid';

export const VALID_PAYOUT_METHODS: readonly PayoutMethod[] = [
  'upi',
  'bank_transfer',
  'paypal',
] as const;

export const VALID_PARTNER_STATUSES: readonly PartnerStatus[] = [
  'pending',
  'active',
  'paused',
] as const;

export const VALID_COMMISSION_STATUSES: readonly CommissionStatus[] = [
  'pending',
  'approved',
  'paid',
] as const;

/**
 * Normalize a referral/partner code to uppercase alphanumeric + hyphens (4-24 chars).
 * Returns null if the candidate is too short or empty after stripping invalid chars.
 */
export function normalizePartnerCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return cleaned.length >= 4 ? cleaned : null;
}

/**
 * Compute partner commission rounded to 2 decimal places, clamping rate to [0, 100].
 */
export function calculateCommission(grossAmount: number, ratePercent: number): number {
  if (!Number.isFinite(grossAmount) || grossAmount <= 0) return 0;
  if (!Number.isFinite(ratePercent) || ratePercent <= 0) return 0;
  const clampedRate = Math.min(100, Math.max(0, ratePercent));
  return Math.round(grossAmount * (clampedRate / 100) * 100) / 100;
}

export function isValidPayoutMethod(val: unknown): val is PayoutMethod {
  return (
    typeof val === 'string' &&
    (VALID_PAYOUT_METHODS as readonly string[]).includes(val)
  );
}

export function isValidPartnerStatus(val: unknown): val is PartnerStatus {
  return (
    typeof val === 'string' &&
    (VALID_PARTNER_STATUSES as readonly string[]).includes(val)
  );
}

export function isValidCommissionStatus(val: unknown): val is CommissionStatus {
  return (
    typeof val === 'string' &&
    (VALID_COMMISSION_STATUSES as readonly string[]).includes(val)
  );
}
