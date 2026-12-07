import { describe, expect, it } from 'vitest';
import {
  calculateCommission,
  isValidCommissionStatus,
  isValidPartnerStatus,
  isValidPayoutMethod,
  normalizePartnerCode,
} from './commission';

describe('partner commission helpers', () => {
  it('normalizes valid partner codes and rejects too-short codes', () => {
    expect(normalizePartnerCode(' piyush_20! ')).toBe('PIYUSH20');
    expect(normalizePartnerCode('agency-pro-01')).toBe('AGENCY-PRO-01');
    expect(normalizePartnerCode('abc')).toBeNull();
    expect(normalizePartnerCode(null)).toBeNull();
  });

  it('calculates 2-decimal commissions accurately and clamps invalid rates', () => {
    expect(calculateCommission(3499, 20)).toBe(699.8);
    expect(calculateCommission(7999, 25)).toBe(1999.75);
    expect(calculateCommission(1000, 150)).toBe(1000);
    expect(calculateCommission(-50, 20)).toBe(0);
    expect(calculateCommission(1000, 0)).toBe(0);
  });

  it('validates payout methods and statuses', () => {
    expect(isValidPayoutMethod('upi')).toBe(true);
    expect(isValidPayoutMethod('crypto')).toBe(false);
    expect(isValidPartnerStatus('active')).toBe(true);
    expect(isValidPartnerStatus('deleted')).toBe(false);
    expect(isValidCommissionStatus('paid')).toBe(true);
    expect(isValidCommissionStatus('refunded')).toBe(false);
  });
});
