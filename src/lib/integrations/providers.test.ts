import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  normalizeStoreDomain,
  verifyShopifyHmac,
  verifyWooCommerceSignature,
} from './providers';

describe('integration provider helpers', () => {
  it('verifies Shopify and WooCommerce base64 HMAC-SHA256 signatures', () => {
    const payload = JSON.stringify({ id: 1042, total_price: '1499.00' });
    const secret = 'shpss_test_secret';
    const sig = crypto
      .createHmac('sha256', secret)
      .update(payload, 'utf8')
      .digest('base64');

    expect(verifyShopifyHmac(payload, sig, secret)).toBe(true);
    expect(verifyShopifyHmac(payload, 'bad-sig', secret)).toBe(false);
    expect(verifyWooCommerceSignature(payload, sig, secret)).toBe(true);
  });

  it('normalizes store domains cleanly', () => {
    expect(normalizeStoreDomain('HTTPS://MyStore.myshopify.com/')).toBe(
      'mystore.myshopify.com'
    );
  });
});
