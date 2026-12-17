import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { computeGstinCheckDigit } from './gstin';
import { lookupGstin } from './lookup';

function makeValidGstin(prefix14: string): string {
  const digit = computeGstinCheckDigit(prefix14);
  if (!digit) throw new Error(`Invalid test prefix: ${prefix14}`);
  return `${prefix14}${digit}`;
}

describe('lookupGstin service', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    delete process.env.SANDBOX_API_KEY;
    delete process.env.SANDBOX_API_SECRET;
    delete process.env.GSTINCHECK_API_KEY;
    delete process.env.APPYFLOW_KEY_SECRET;
    delete process.env.GST_LOOKUP_URL;
    delete process.env.GST_API_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('rejects invalid GSTIN before making external calls', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const result = await lookupGstin('BADGSTIN');

    expect(result.ok).toBe(false);
    expect(result.error).toContain('15 characters');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns verified structural metadata when no external GSP key is configured', async () => {
    const gstin = makeValidGstin('24AABCU9603R1Z');
    const result = await lookupGstin(gstin);

    expect(result.ok).toBe(true);
    expect(result.profile?.gstin).toBe(gstin);
    expect(result.profile?.source).toBe('decoded_gstin');
    expect(result.profile?.liveLookupConfigured).toBe(false);
    expect(result.profile?.stateName).toBe('Gujarat');
    expect(result.profile?.pan).toBe('AABCU9603R');
  });

  it('fetches and normalizes live data when GST_LOOKUP_URL is configured', async () => {
    const gstin = makeValidGstin('27AABCU9603R1Z');
    process.env.GST_LOOKUP_URL = 'https://gst.example.test/v1/search?gstin={gstin}';
    process.env.GST_API_KEY = 'secret-key';

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            lgnm: 'ORANTE TECHNOLOGIES PRIVATE LIMITED',
            tradeNam: 'Orante Tech',
            sts: 'Active',
            dty: 'Regular',
            ctb: 'Private Limited Company',
            rgdt: '15/08/2020',
            pradr: { adr: '101 Ring Road, Mumbai, Maharashtra, 400001' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const result = await lookupGstin(gstin);

    expect(result.ok).toBe(true);
    expect(result.profile?.source).toBe('live_api');
    expect(result.profile?.tradeName).toBe('Orante Tech');
    expect(result.profile?.legalName).toBe('ORANTE TECHNOLOGIES PRIVATE LIMITED');
    expect(result.profile?.address).toContain('Ring Road');
  });

  it('falls back gracefully to decoded GSTIN metadata when live provider fails', async () => {
    const gstin = makeValidGstin('29AABCU9603R1Z');
    process.env.GSTINCHECK_API_KEY = 'demo-key';

    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network timeout'));

    const result = await lookupGstin(gstin);

    expect(result.ok).toBe(true);
    expect(result.profile?.source).toBe('decoded_gstin');
    expect(result.profile?.liveLookupConfigured).toBe(true);
    expect(result.profile?.stateName).toBe('Karnataka');
    expect(result.profile?.warning).toContain('did not return company records');
  });
});
