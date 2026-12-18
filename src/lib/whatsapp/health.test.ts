import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formatMessagingLimitTier,
  normalizeQualityRating,
  probeSocialChannelToken,
} from './health';

describe('WhatsApp & Meta health helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('formats Meta v21 messaging limit tiers into clear 24h labels', () => {
    expect(formatMessagingLimitTier('TIER_250')).toEqual({
      tier: 'TIER_250',
      label: '250 / 24h',
      dailyUniqueCustomers: 250,
    });
    expect(formatMessagingLimitTier('TIER_10K')).toEqual({
      tier: 'TIER_10K',
      label: '10,000 / 24h',
      dailyUniqueCustomers: 10000,
    });
    expect(formatMessagingLimitTier('TIER_UNLIMITED')).toEqual({
      tier: 'TIER_UNLIMITED',
      label: 'Unlimited / 24h',
      dailyUniqueCustomers: null,
    });
    expect(formatMessagingLimitTier(null).label).toBe('Not reported by Meta');
  });

  it('normalizes Meta quality ratings consistently', () => {
    expect(normalizeQualityRating('green')).toEqual({
      rating: 'GREEN',
      label: 'High (Green)',
    });
    expect(normalizeQualityRating('YELLOW').rating).toBe('YELLOW');
    expect(normalizeQualityRating('RED').rating).toBe('RED');
    expect(normalizeQualityRating(undefined).rating).toBe('UNKNOWN');
  });

  it('probes Facebook/Instagram Graph tokens and reports healthy vs expired states', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ id: 'page-1', name: 'Orante Studio' }), {
          status: 200,
        })
      )
    );

    const ok = await probeSocialChannelToken({
      channel: 'messenger',
      externalAccountId: 'page-1',
      accessToken: 'valid-token',
    });
    expect(ok).toEqual({
      healthy: true,
      resolvedName: 'Orante Studio',
      error: null,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ error: { message: 'Error validating access token' } }),
          { status: 400 }
        )
      )
    );

    const bad = await probeSocialChannelToken({
      channel: 'instagram',
      externalAccountId: 'ig-1',
      accessToken: 'expired-token',
    });
    expect(bad.healthy).toBe(false);
    expect(bad.error).toContain('access token');
  });
});
