import crypto from 'node:crypto';

export type IntegrationProvider = 'shopify' | 'woocommerce' | 'hubspot' | 'zoho';

export const INTEGRATION_PROVIDERS: Record<
  IntegrationProvider,
  {
    id: IntegrationProvider;
    name: string;
    category: 'E-Commerce' | 'CRM';
    description: string;
    domainLabel: string;
    domainPlaceholder: string;
    tokenLabel: string;
    webhookPath: string | null;
    defaultPlaybooks: { key: string; label: string; enabled: boolean }[];
  }
> = {
  shopify: {
    id: 'shopify',
    name: 'Shopify',
    category: 'E-Commerce',
    description: 'Sync catalog products, confirm orders on WhatsApp, and recover abandoned carts.',
    domainLabel: 'Shopify Store Domain',
    domainPlaceholder: 'your-store.myshopify.com',
    tokenLabel: 'Shopify Admin API Access Token',
    webhookPath: '/api/integrations/shopify/webhook',
    defaultPlaybooks: [
      { key: 'abandoned_cart', label: 'Abandoned Cart Recovery Reminder', enabled: true },
      { key: 'order_confirmed', label: 'Order Confirmation + Receipt', enabled: true },
      { key: 'cod_verify', label: 'COD Verification Prompt', enabled: true },
    ],
  },
  woocommerce: {
    id: 'woocommerce',
    name: 'WooCommerce',
    category: 'E-Commerce',
    description: 'Connect your WordPress store for order alerts, shipping tracking, and COD confirmations.',
    domainLabel: 'WordPress Store URL',
    domainPlaceholder: 'https://shop.example.com',
    tokenLabel: 'Consumer Key : Consumer Secret',
    webhookPath: '/api/integrations/woocommerce/webhook',
    defaultPlaybooks: [
      { key: 'order_confirmed', label: 'New Woo Order Alert', enabled: true },
      { key: 'tracking_update', label: 'Shipment Tracking Update', enabled: true },
    ],
  },
  hubspot: {
    id: 'hubspot',
    name: 'HubSpot CRM',
    category: 'CRM',
    description: 'Two-way sync between wacrm Contacts/Deals and HubSpot Contacts & Pipelines.',
    domainLabel: 'HubSpot Portal ID',
    domainPlaceholder: '4819201',
    tokenLabel: 'HubSpot Private App Token',
    webhookPath: null,
    defaultPlaybooks: [
      { key: 'sync_contacts', label: 'Push New CRM Contacts to HubSpot', enabled: true },
      { key: 'sync_deals', label: 'Sync Deal Stages', enabled: true },
    ],
  },
  zoho: {
    id: 'zoho',
    name: 'Zoho CRM',
    category: 'CRM',
    description: 'Sync Indian & global Zoho Leads/Deals with WhatsApp automation triggers.',
    domainLabel: 'Zoho API Region Domain',
    domainPlaceholder: 'https://www.zohoapis.in',
    tokenLabel: 'Zoho OAuth Refresh / Access Token',
    webhookPath: null,
    defaultPlaybooks: [
      { key: 'sync_leads', label: 'Create Zoho Lead on Inbound Message', enabled: true },
      { key: 'sync_deals', label: 'Sync Pipeline Stage Updates', enabled: true },
    ],
  },
};

export function isValidIntegrationProvider(
  val: unknown
): val is IntegrationProvider {
  return (
    val === 'shopify' ||
    val === 'woocommerce' ||
    val === 'hubspot' ||
    val === 'zoho'
  );
}

export function verifyShopifyHmac(
  rawBody: string,
  hmacHeader: string | null,
  secret: string
): boolean {
  if (!hmacHeader || !secret) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf8')
    .digest('base64');
  const a = Buffer.from(hmacHeader.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyWooCommerceSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf8')
    .digest('base64');
  const a = Buffer.from(signatureHeader.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function normalizeStoreDomain(domain: string): string {
  return domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
}
