import { describe, it, expect } from 'vitest';
import {
  extractPhoneCountryCode,
  getCountryLabel,
  getReferralSourceLabel,
} from './country-and-source';

describe('Contacts Phone Country & Referral Source helpers', () => {
  it('extracts longest matching country code from E.164 and 00-prefixed numbers', () => {
    expect(extractPhoneCountryCode('+91 98765 43210')).toBe('IN');
    expect(extractPhoneCountryCode('+971501234567')).toBe('AE');
    expect(extractPhoneCountryCode('00447911123456')).toBe('GB');
    expect(extractPhoneCountryCode('+14155550123')).toBe('US');
    expect(extractPhoneCountryCode('+8801711000000')).toBe('BD');
    expect(extractPhoneCountryCode('12345')).toBeNull();
  });

  it('formats human-readable country and referral source labels', () => {
    expect(getCountryLabel('IN')).toBe('India (+91)');
    expect(getCountryLabel('XX')).toBe('XX');
    expect(getReferralSourceLabel('ctwa_ad')).toBe('Click-to-WhatsApp Ad');
    expect(getReferralSourceLabel('custom_landing')).toBe('Custom Landing');
    expect(getReferralSourceLabel(null)).toBeNull();
  });
});
