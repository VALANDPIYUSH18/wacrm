import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { computeGstinCheckDigit } from '@/lib/gst/gstin';
import { __resetRateLimitForTests } from '@/lib/rate-limit';

function makeValidGstin(prefix14: string): string {
  const digit = computeGstinCheckDigit(prefix14);
  if (!digit) throw new Error(`Invalid test prefix: ${prefix14}`);
  return `${prefix14}${digit}`;
}

const mockUpdate = vi.fn();
const mockEq = vi.fn();
const mockSelect = vi.fn();
const mockSingle = vi.fn();

vi.mock('@/lib/auth/account', async () => {
  const actual = await vi.importActual<typeof import('@/lib/auth/account')>(
    '@/lib/auth/account'
  );
  return {
    ...actual,
    requireRole: vi.fn(async () => ({
      userId: 'user-1',
      accountId: 'acct-1',
      role: 'owner',
      account: { id: 'acct-1', name: 'My account' },
      supabase: {
        from: vi.fn(() => ({
          update: mockUpdate.mockImplementation(() => ({
            eq: mockEq.mockImplementation(() => ({
              select: mockSelect.mockImplementation(() => ({
                single: mockSingle,
              })),
            })),
          })),
        })),
      },
    })),
  };
});

describe('POST /api/account/gst', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetRateLimitForTests();
  });

  it('rejects invalid GSTIN with 400', async () => {
    const req = new Request('http://localhost:3000/api/account/gst', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gstin: 'BAD_GSTIN' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it('decodes GSTIN metadata, updates workspace name, and sets currency INR', async () => {
    const gstin = makeValidGstin('27AABCU9603R1Z');
    mockSingle.mockResolvedValue({
      data: {
        id: 'acct-1',
        name: 'Acme Studio',
        default_currency: 'INR',
        gstin,
        gst_pan: 'AABCU9603R',
        gst_state: 'Maharashtra',
        gst_state_code: '27',
      },
      error: null,
    });

    const req = new Request('http://localhost:3000/api/account/gst', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gstin,
        businessName: 'Acme Studio',
        autoFetch: false,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        gstin,
        gst_pan: 'AABCU9603R',
        gst_state: 'Maharashtra',
        gst_state_code: '27',
        name: 'Acme Studio',
        default_currency: 'INR',
      })
    );
  });
});
