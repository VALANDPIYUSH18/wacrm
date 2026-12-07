import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequireRole = vi.fn();
vi.mock('@/lib/auth/account', () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  toErrorResponse: vi.fn((err: unknown) =>
    Response.json({ error: String(err) }, { status: 500 })
  ),
}));

import { DELETE } from './route';

describe('DELETE /api/campaigns/links/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 404 when link does not exist in active account', async () => {
    mockRequireRole.mockResolvedValue({
      accountId: 'acc-1',
      supabase: {
        from: () => ({
          delete: () => ({
            eq: () => ({
              eq: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          }),
        }),
      },
    });

    const res = await DELETE(new Request('http://localhost/api/campaigns/links/l1'), {
      params: Promise.resolve({ id: 'l1' }),
    });
    expect(res.status).toBe(404);
  });

  it('deletes tracked link when owned by active account', async () => {
    mockRequireRole.mockResolvedValue({
      accountId: 'acc-1',
      supabase: {
        from: () => ({
          delete: () => ({
            eq: () => ({
              eq: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: { id: 'l1' }, error: null }),
                }),
              }),
            }),
          }),
        }),
      },
    });

    const res = await DELETE(new Request('http://localhost/api/campaigns/links/l1'), {
      params: Promise.resolve({ id: 'l1' }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
  });
});
