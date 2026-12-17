import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './route';
import { computeGstinCheckDigit } from '@/lib/gst/gstin';
import { __resetRateLimitForTests } from '@/lib/rate-limit';

function makeValidGstin(prefix14: string): string {
  const digit = computeGstinCheckDigit(prefix14);
  if (!digit) throw new Error(`Invalid test prefix: ${prefix14}`);
  return `${prefix14}${digit}`;
}

describe('GET /api/gst/lookup', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    __resetRateLimitForTests();
    delete process.env.SANDBOX_API_KEY;
    delete process.env.SANDBOX_API_SECRET;
    delete process.env.GSTINCHECK_API_KEY;
    delete process.env.APPYFLOW_KEY_SECRET;
    delete process.env.GST_LOOKUP_URL;
  });

  it('returns 400 when gstin parameter is missing or malformed', async () => {
    const missing = await GET(new Request('http://localhost:3000/api/gst/lookup'));
    expect(missing.status).toBe(400);

    const malformed = await GET(
      new Request('http://localhost:3000/api/gst/lookup?gstin=INVALID123')
    );
    expect(malformed.status).toBe(400);
  });

  it('returns 200 with decoded state & PAN for a valid GSTIN', async () => {
    const gstin = makeValidGstin('24AABCU9603R1Z');
    const res = await GET(
      new Request(`http://localhost:3000/api/gst/lookup?gstin=${gstin}`)
    );
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.profile.gstin).toBe(gstin);
    expect(json.profile.stateName).toBe('Gujarat');
    expect(json.profile.pan).toBe('AABCU9603R');
  });
});
