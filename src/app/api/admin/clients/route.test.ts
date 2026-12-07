import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mockGetUser = vi.fn();
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: {
      getUser: (...args: unknown[]) => mockGetUser(...args),
    },
  }),
}));

const mockAccountSingle = vi.fn();
const mockSubSingle = vi.fn();
const mockSubUpsert = vi.fn(() => ({
  select: vi.fn(() => ({
    single: mockSubSingle,
  })),
}));
const mockProfileMaybeSingle = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === 'accounts') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: mockAccountSingle,
            })),
          })),
        };
      }
      if (table === 'subscriptions') {
        return {
          upsert: mockSubUpsert,
        };
      }
      if (table === 'profiles') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              limit: vi.fn(() => ({
                maybeSingle: mockProfileMaybeSingle,
              })),
            })),
          })),
        };
      }
      return {};
    }),
  })),
}));

const mockLogAuditEvent = vi.fn().mockResolvedValue(null);
vi.mock('@/lib/governance/service', () => ({
  logAuditEvent: (...args: unknown[]) => mockLogAuditEvent(...args),
}));

import { PATCH } from './route';

function makePatchRequest(body: unknown) {
  return new NextRequest('http://localhost:3000/api/admin/clients', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('PATCH /api/admin/clients', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = {
      ...originalEnv,
      PLATFORM_ADMIN_EMAILS: 'superadmin@platform.com',
      NEXT_PUBLIC_SUPABASE_URL: 'https://test.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'service_role_key',
    };
  });

  it('returns 401 when unauthenticated', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const res = await PATCH(
      makePatchRequest({ accountId: 'acc-1', planTier: 'growth', status: 'active' })
    );
    expect(res.status).toBe(401);
  });

  it('returns 403 when caller is not in PLATFORM_ADMIN_EMAILS', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'u1', email: 'tenant@example.com' } },
    });
    const res = await PATCH(
      makePatchRequest({ accountId: 'acc-1', planTier: 'growth', status: 'active' })
    );
    expect(res.status).toBe(403);
  });

  it('returns 400 on invalid planTier or status', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'u1', email: 'superadmin@platform.com' } },
    });

    const badPlan = await PATCH(
      makePatchRequest({ accountId: 'acc-1', planTier: 'enterprise', status: 'active' })
    );
    expect(badPlan.status).toBe(400);

    const badStatus = await PATCH(
      makePatchRequest({ accountId: 'acc-1', planTier: 'growth', status: 'paused' })
    );
    expect(badStatus.status).toBe(400);
  });

  it('returns 404 when target workspace does not exist', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'u1', email: 'superadmin@platform.com' } },
    });
    mockAccountSingle.mockResolvedValue({ data: null, error: null });

    const res = await PATCH(
      makePatchRequest({ accountId: 'missing-acc', planTier: 'growth', status: 'active' })
    );
    expect(res.status).toBe(404);
  });

  it('upserts subscription, logs audit event, and returns updated quota limits', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'u1', email: 'superadmin@platform.com' } },
    });
    mockAccountSingle.mockResolvedValue({
      data: { id: 'acc-1', name: 'Acme Workspace' },
      error: null,
    });
    mockSubSingle.mockResolvedValue({
      data: {
        id: 'sub-1',
        account_id: 'acc-1',
        plan_tier: 'scale',
        status: 'active',
        current_period_end: '2027-01-06T00:00:00.000Z',
      },
      error: null,
    });
    mockProfileMaybeSingle.mockResolvedValue({
      data: { id: 'prof-1' },
      error: null,
    });

    const res = await PATCH(
      makePatchRequest({
        accountId: 'acc-1',
        planTier: 'scale',
        status: 'active',
        periodDays: 30,
      })
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.client).toEqual({
      id: 'acc-1',
      plan_tier: 'scale',
      status: 'active',
      current_period_end: '2027-01-06T00:00:00.000Z',
      max_seats: 15,
      max_monthly_broadcasts: 50000,
    });
    expect(mockSubUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        account_id: 'acc-1',
        plan_tier: 'scale',
        status: 'active',
        cancel_at_period_end: false,
      }),
      { onConflict: 'account_id' }
    );
    expect(mockLogAuditEvent).toHaveBeenCalledTimes(1);
  });
});
