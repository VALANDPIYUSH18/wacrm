import { describe, it, expect } from 'vitest';
import { getPostAuthPath, buildAuthCallbackUrl } from './redirect';

describe('auth redirect helpers', () => {
  it('defaults to /dashboard when no invite or ref is given', () => {
    expect(getPostAuthPath()).toBe('/dashboard');
    expect(getPostAuthPath({ inviteToken: null, partnerRef: '   ' })).toBe('/dashboard');
  });

  it('prioritizes invite token over partner ref', () => {
    expect(
      getPostAuthPath({ inviteToken: 'inv_123/abc', partnerRef: 'PARTNER1' })
    ).toBe('/join/inv_123%2Fabc');
  });

  it('appends encoded partner ref to /dashboard', () => {
    expect(getPostAuthPath({ partnerRef: 'PARTNER 1' })).toBe(
      '/dashboard?ref=PARTNER%201'
    );
  });

  it('builds /auth/callback URL without double slashes', () => {
    expect(
      buildAuthCallbackUrl('https://wacrm-peach-iota.vercel.app/', {
        partnerRef: 'ACME',
      })
    ).toBe(
      'https://wacrm-peach-iota.vercel.app/auth/callback?next=%2Fdashboard%3Fref%3DACME'
    );
  });
});
