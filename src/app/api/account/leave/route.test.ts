import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/auth/account', () => ({
  getCurrentAccount: vi.fn(),
  toErrorResponse: vi.fn((err: unknown) =>
    new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Error' }),
      { status: 500 }
    )
  ),
}));

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(() => ({ success: true })),
  rateLimitResponse: vi.fn(),
  RATE_LIMITS: { adminAction: { limit: 30, windowMs: 60_000 } },
}));

import { POST } from './route';
import { getCurrentAccount } from '@/lib/auth/account';

describe('POST /api/account/leave', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks workspace owners from leaving without transferring ownership', async () => {
    vi.mocked(getCurrentAccount).mockResolvedValue({
      userId: 'user-owner',
      accountId: 'acc-1',
      role: 'owner',
      supabase: {} as never,
    } as never);

    const res = await POST();
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/transfer ownership/i);
  });

  it('calls leave_account RPC for non-owner members and returns newPersonalAccountId', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'acc-personal-2', error: null });
    vi.mocked(getCurrentAccount).mockResolvedValue({
      userId: 'user-agent',
      accountId: 'acc-1',
      role: 'agent',
      supabase: { rpc } as never,
    } as never);

    const res = await POST();
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('leave_account');
    const json = await res.json();
    expect(json).toEqual({ ok: true, newPersonalAccountId: 'acc-personal-2' });
  });
});
