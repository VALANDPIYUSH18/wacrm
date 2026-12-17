import { describe, it, expect } from 'vitest';
import {
  computeGstinCheckDigit,
  validateGstin,
  decodeGstinMetadata,
  normalizeGstApiPayload,
  normalizeGstin,
} from './gstin';

// Build valid test GSTINs using the official check-digit algorithm
function makeValidGstin(prefix14: string): string {
  const digit = computeGstinCheckDigit(prefix14);
  if (!digit) throw new Error(`Invalid test prefix: ${prefix14}`);
  return `${prefix14}${digit}`;
}

describe('GSTIN parser, checksum, and normalizer', () => {
  it('normalizes lowercase and non-alphanumeric noise', () => {
    expect(normalizeGstin(' 27aabcu9603r1z ')).toBe('27AABCU9603R1Z');
  });

  it('validates format and official mod-36 check digit', () => {
    const validGstin = makeValidGstin('27AABCU9603R1Z');
    const res = validateGstin(validGstin.toLowerCase());

    expect(res.valid).toBe(true);
    expect(res.checksumValid).toBe(true);
    expect(res.normalized).toBe(validGstin);
  });

  it('rejects GSTIN with wrong check digit or malformed PAN', () => {
    const validGstin = makeValidGstin('24AAACC1206D1Z');
    const last = validGstin[14];
    const tampered = `${validGstin.slice(0, 14)}${last === '0' ? '1' : '0'}`;

    expect(validateGstin(tampered).valid).toBe(false);
    expect(validateGstin(tampered).error).toContain('check digit');
    expect(validateGstin('27INVALIDPAN001').valid).toBe(false);
  });

  it('decodes state, PAN, and constitution from valid GSTIN without API calls', () => {
    const validGstin = makeValidGstin('24AABCU9603R1Z');
    const decoded = decodeGstinMetadata(validGstin);

    expect(decoded).not.toBeNull();
    expect(decoded?.stateCode).toBe('24');
    expect(decoded?.stateName).toBe('Gujarat');
    expect(decoded?.pan).toBe('AABCU9603R');
    expect(decoded?.entityType).toBe('Company');
    expect(decoded?.source).toBe('decoded_gstin');
  });

  it('normalizes GSTN-shaped GSP API responses cleanly', () => {
    const validGstin = makeValidGstin('27AABCU9603R1Z');
    const profile = normalizeGstApiPayload(validGstin, {
      data: {
        lgnm: 'ACME COMMERCE PRIVATE LIMITED',
        tradeNam: 'Acme Commerce',
        sts: 'Active',
        dty: 'Regular',
        ctb: 'Private Limited Company',
        rgdt: '01/07/2017',
        pradr: {
          addr: {
            bno: '402',
            bnm: 'Trade Tower',
            st: 'MG Road',
            loc: 'Andheri West',
            dst: 'Mumbai',
            stcd: 'Maharashtra',
            pncd: '400053',
          },
        },
      },
    });

    expect(profile).not.toBeNull();
    expect(profile?.source).toBe('live_api');
    expect(profile?.legalName).toBe('ACME COMMERCE PRIVATE LIMITED');
    expect(profile?.tradeName).toBe('Acme Commerce');
    expect(profile?.status).toBe('Active');
    expect(profile?.address).toContain('402, Trade Tower');
    expect(profile?.pan).toBe('AABCU9603R');
  });

  it('keeps clean stateName instead of overwriting with raw stj jurisdiction string', () => {
    const validGstin = makeValidGstin('27AABCU9603R1Z');
    const profile = normalizeGstApiPayload(validGstin, {
      flag: true,
      data: {
        lgnm: 'ACME MOTORS LIMITED',
        tradeNam: 'ACME MOTORS LIMITED',
        stj: 'State - Maharashtra,Zone - PUNE_SOUTH_WEST,Division - PUNE_NORTH_WEST',
        sts: 'Active',
        dty: 'Regular',
        ctb: 'Public Limited Company',
        rgdt: '01/07/2017',
        pradr: {
          adr: 'Chikhali Road, Pune, Maharashtra, 411062',
          addr: { stcd: 'Maharashtra' },
        },
      },
    });

    expect(profile?.stateName).toBe('Maharashtra');
    expect(profile?.address).toBe('Chikhali Road, Pune, Maharashtra, 411062');
  });
});
