import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRequireRole = vi.fn();

vi.mock('@/lib/auth/account', async () => {
  const actual = await vi.importActual<typeof import('@/lib/auth/account')>('@/lib/auth/account');
  return {
    ...actual,
    requireRole: (...args: unknown[]) => mockRequireRole(...args),
  };
});

describe('POST /api/demo/seed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns alreadySeeded when demo contacts already exist in workspace', async () => {
    const supabaseMock = {
      from: vi.fn((table: string) => {
        if (table === 'accounts') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({ data: { default_currency: 'INR' } }),
          };
        }
        if (table === 'contacts') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({ data: [{ id: 'existing-contact-1' }] }),
          };
        }
        return {};
      }),
    };

    mockRequireRole.mockResolvedValue({
      supabase: supabaseMock,
      accountId: 'acct-1',
      userId: 'user-1',
      account: { id: 'acct-1', name: 'Demo' },
    });

    const { POST } = await import('./route');
    const res = await POST();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.seeded).toBe(false);
    expect(json.alreadySeeded).toBe(true);
  });

  it('seeds contacts, conversations, pipeline deals, and products on fresh workspace', async () => {
    const mockMessageInsert = vi.fn().mockResolvedValue({ error: null });
    const mockDealsInsert = vi.fn().mockReturnValue({
      select: vi.fn().mockResolvedValue({ data: [{ id: 'd1' }, { id: 'd2' }, { id: 'd3' }] }),
    });
    const mockProductsUpsert = vi.fn().mockReturnValue({
      select: vi.fn().mockResolvedValue({ data: [{ id: 'p1' }, { id: 'p2' }] }),
    });

    const supabaseMock = {
      from: vi.fn((table: string) => {
        if (table === 'accounts') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({ data: { default_currency: 'INR' } }),
          };
        }
        if (table === 'contacts') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({ data: [] }),
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockResolvedValue({
                data: [
                  { id: 'c1', phone: '+919820011001', name: 'Aarav Mehta' },
                  { id: 'c2', phone: '+919820011002', name: 'Priya Sharma' },
                  { id: 'c3', phone: '+919820011003', name: 'Dr. Rohan Nair' },
                ],
                error: null,
              }),
            }),
          };
        }
        if (table === 'conversations') {
          return {
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { id: 'conv-1', contact_id: 'c1' },
                }),
              }),
            }),
          };
        }
        if (table === 'messages') {
          return { insert: mockMessageInsert };
        }
        if (table === 'pipelines') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({ data: null }),
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: { id: 'pipe-1' } }),
              }),
            }),
          };
        }
        if (table === 'pipeline_stages') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockResolvedValue({ data: [] }),
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [
                    { id: 'st-1', position: 0 },
                    { id: 'st-2', position: 1 },
                  ],
                }),
              }),
            }),
          };
        }
        if (table === 'deals') {
          return { insert: mockDealsInsert };
        }
        if (table === 'products') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockResolvedValue({ count: 0 }),
            upsert: mockProductsUpsert,
          };
        }
        return {};
      }),
    };

    mockRequireRole.mockResolvedValue({
      supabase: supabaseMock,
      accountId: 'acct-1',
      userId: 'user-1',
      account: { id: 'acct-1', name: 'Demo' },
    });

    const { POST } = await import('./route');
    const res = await POST();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.seeded).toBe(true);
    expect(json.counts).toEqual({
      contacts: 3,
      conversations: 3,
      deals: 3,
      products: 2,
    });
    expect(mockMessageInsert).toHaveBeenCalledTimes(3);
    expect(mockDealsInsert).toHaveBeenCalled();
  });
});
