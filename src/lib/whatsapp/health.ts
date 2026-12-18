export type NormalizedQuality = 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';

export interface FormattedMessagingLimit {
  tier: string;
  label: string;
  dailyUniqueCustomers: number | null;
}

const TIER_MAP: Record<string, { label: string; limit: number | null }> = {
  TIER_250: { label: '250 / 24h', limit: 250 },
  TIER_50: { label: '50 / 24h', limit: 50 },
  TIER_1K: { label: '1,000 / 24h', limit: 1000 },
  TIER_2K: { label: '2,000 / 24h', limit: 2000 },
  TIER_10K: { label: '10,000 / 24h', limit: 10000 },
  TIER_100K: { label: '100,000 / 24h', limit: 100000 },
  TIER_UNLIMITED: { label: 'Unlimited / 24h', limit: null },
};

/**
 * Convert Meta's `whatsapp_business_manager_messaging_limit` (or legacy
 * `messaging_limit_tier`) enum into a human-readable 24-hour limit label.
 */
export function formatMessagingLimitTier(
  rawTier?: string | null
): FormattedMessagingLimit {
  const tier = rawTier?.trim().toUpperCase() || 'UNKNOWN';
  const known = TIER_MAP[tier];
  if (known) {
    return {
      tier,
      label: known.label,
      dailyUniqueCustomers: known.limit,
    };
  }
  if (tier === 'TIER_NOT_SET' || tier === 'UNKNOWN') {
    return {
      tier,
      label: 'Not reported by Meta',
      dailyUniqueCustomers: null,
    };
  }
  return {
    tier,
    label: tier.replace(/^TIER_/, '').replace(/_/g, ' '),
    dailyUniqueCustomers: null,
  };
}

export function normalizeQualityRating(raw?: string | null): {
  rating: NormalizedQuality;
  label: string;
} {
  const upper = raw?.trim().toUpperCase();
  if (upper === 'GREEN') return { rating: 'GREEN', label: 'High (Green)' };
  if (upper === 'YELLOW') return { rating: 'YELLOW', label: 'Medium (Yellow)' };
  if (upper === 'RED') return { rating: 'RED', label: 'Low (Red)' };
  return { rating: 'UNKNOWN', label: 'Pending / Unknown' };
}

export interface SocialChannelHealthProbe {
  healthy: boolean;
  resolvedName: string | null;
  error: string | null;
}

/**
 * Ping Meta Graph API v21.0 to confirm a connected Facebook Page or Instagram
 * Business access token is still valid and authorized.
 */
export async function probeSocialChannelToken(args: {
  channel: 'instagram' | 'messenger';
  externalAccountId: string;
  accessToken: string;
}): Promise<SocialChannelHealthProbe> {
  const { channel, externalAccountId, accessToken } = args;
  const fields = channel === 'instagram' ? 'id,username,name' : 'id,name';
  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(externalAccountId)}?fields=${fields}`;

  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    });

    const data = (await res.json().catch(() => null)) as {
      id?: string;
      name?: string;
      username?: string;
      error?: { message?: string };
    } | null;

    if (!res.ok) {
      return {
        healthy: false,
        resolvedName: null,
        error: data?.error?.message || `Meta API HTTP ${res.status}`,
      };
    }

    return {
      healthy: true,
      resolvedName: data?.username ? `@${data.username}` : data?.name ?? null,
      error: null,
    };
  } catch (err) {
    return {
      healthy: false,
      resolvedName: null,
      error: err instanceof Error ? err.message : 'Network error reaching Meta',
    };
  }
}
