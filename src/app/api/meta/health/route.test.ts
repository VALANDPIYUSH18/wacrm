import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './route';

const mockGetAccountEntitlements = vi.fn();
const mockVerifyPhoneNumber = vi.fn();
const mockDecrypt = vi.fn((val: string) => `decrypted:${val}`);
const mockProbeSocial = vi.fn();

const mockWhatsappMaybeSingle = vi.fn();
const mockChannelsEq = vi.fn();

vi.mock('@/lib/auth/account', async () => {
  const actual = await vi.importActual<typeof import('@/lib/auth/account')>(
    '@/lib/auth/account'
  );
  return {
    ...actual,
    getCurrentAccount: vi.fn(async () => ({
      userId: 'user-1',
      accountId: 'acct-1',
      role: 'owner',
      account: { id: 'acct-1', name: 'Orante Workspace' },
      supabase: {
        from: vi.fn((table: string) => {
          if (table === 'whatsapp_config') {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: mockWhatsappMaybeSingle,
                }),
              }),
            };
          }
          if (table === 'social_channels') {
            return {
              select: () => ({
                eq: mockChannelsEq,
              }),
            };
          }
          return {};
        }),
      },
    })),
  };
});

vi.mock('@/lib/billing/entitlements', () => ({
  getAccountEntitlements: (...args: unknown[]) => mockGetAccountEntitlements(...args),
}));

vi.mock('@/lib/whatsapp/meta-api', () => ({
  verifyPhoneNumber: (...args: unknown[]) => mockVerifyPhoneNumber(...args),
}));

vi.mock('@/lib/whatsapp/encryption', () => ({
  decrypt: (v: string) => mockDecrypt(v),
}));

vi.mock('@/lib/whatsapp/health', async () => {
  const actual = await vi.importActual<typeof import('@/lib/whatsapp/health')>(
    '@/lib/whatsapp/health'
  );
  return {
    ...actual,
    probeSocialChannelToken: (...args: unknown[]) => mockProbeSocial(...args),
  };
});

describe('GET /api/meta/health', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAccountEntitlements.mockResolvedValue({
      planTier: 'growth',
      status: 'trialing',
      isTrialExpired: false,
      isSubscriptionInactive: false,
      maxSeats: 5,
      maxMonthlyBroadcasts: 500,
      hasAutomations: true,
      hasAiReplies: true,
      currentSeats: 1,
      canInviteSeat: true,
      currentMonthlyBroadcasts: 12,
      canSendBroadcast: true,
    });
  });

  it('returns WhatsApp quality, Meta 24h messaging limit, FB/IG health, and plan broadcast quota', async () => {
    mockWhatsappMaybeSingle.mockResolvedValue({
      data: {
        phone_number_id: 'pn-1',
        waba_id: 'waba-1',
        access_token: 'enc-token',
        registered_at: '2026-12-10T00:00:00Z',
      },
    });
    mockChannelsEq.mockResolvedValue({
      data: [
        {
          id: 'ch-1',
          channel: 'messenger',
          external_account_id: 'page-1',
          handle_or_name: 'Orante Page',
          webhook_subscribed: true,
          access_token_encrypted: 'enc-fb-token',
        },
      ],
    });
    mockVerifyPhoneNumber.mockResolvedValue({
      id: 'pn-1',
      display_phone_number: '+91 98765 43210',
      verified_name: 'Orante CRM',
      quality_rating: 'GREEN',
      whatsapp_business_manager_messaging_limit: 'TIER_10K',
      health_status: {
        can_send_message: 'AVAILABLE',
        entities: [],
      },
    });
    mockProbeSocial.mockResolvedValue({
      healthy: true,
      resolvedName: 'Orante Page',
      error: null,
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.whatsapp.connected).toBe(true);
    expect(json.whatsapp.quality.rating).toBe('GREEN');
    expect(json.whatsapp.messagingLimit.label).toBe('10,000 / 24h');
    expect(json.whatsapp.canSendMessage).toBe('AVAILABLE');
    expect(json.socialChannels[0].healthy).toBe(true);
    expect(json.planQuota.maxMonthlyBroadcasts).toBe(500);
    expect(json.planQuota.remainingMonthlyBroadcasts).toBe(488);
  });
});
