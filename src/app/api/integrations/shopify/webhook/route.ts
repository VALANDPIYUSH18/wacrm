import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { decrypt } from '@/lib/whatsapp/encryption';
import {
  normalizeStoreDomain,
  verifyShopifyHmac,
} from '@/lib/integrations/providers';

/**
 * POST /api/integrations/shopify/webhook
 * Receives Shopify orders/create or checkouts/create webhooks, verifies HMAC,
 * logs the event, and syncs the customer/order into wacrm.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const shopDomainHeader = request.headers.get('x-shopify-shop-domain') || '';
  const hmacHeader = request.headers.get('x-shopify-hmac-sha256');
  const topic = request.headers.get('x-shopify-topic') || 'orders/create';

  const storeDomain = normalizeStoreDomain(shopDomainHeader);
  if (!storeDomain) {
    return NextResponse.json({ error: 'Missing X-Shopify-Shop-Domain' }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: integration } = await admin
    .from('workspace_integrations')
    .select('*')
    .eq('provider', 'shopify')
    .eq('store_domain', storeDomain)
    .maybeSingle();

  if (!integration || !integration.webhook_secret_encrypted) {
    return NextResponse.json({ error: 'Shopify store not connected' }, { status: 404 });
  }

  const secret = decrypt(integration.webhook_secret_encrypted as string);
  if (!verifyShopifyHmac(rawBody, hmacHeader, secret)) {
    return NextResponse.json({ error: 'Invalid Shopify HMAC' }, { status: 401 });
  }

  const payload = JSON.parse(rawBody) as {
    id?: number | string;
    total_price?: string;
    currency?: string;
    phone?: string;
    email?: string;
    customer?: { first_name?: string; last_name?: string; phone?: string; email?: string };
  };

  const accountId = integration.account_id as string;
  const phone = payload.phone || payload.customer?.phone || '';
  const name = [payload.customer?.first_name, payload.customer?.last_name]
    .filter(Boolean)
    .join(' ')
    .trim();

  if (phone) {
    const { data: account } = await admin
      .from('accounts')
      .select('owner_user_id')
      .eq('id', accountId)
      .maybeSingle();
    await admin.from('contacts').upsert(
      {
        account_id: accountId,
        user_id: (account?.owner_user_id as string) ?? accountId,
        phone,
        name: name || phone,
        email: payload.email || payload.customer?.email || null,
      },
      { onConflict: 'account_id,phone' }
    );
  }

  await admin.from('integration_sync_logs').insert({
    account_id: accountId,
    provider: 'shopify',
    event_type: topic,
    status: 'success',
    records_processed: 1,
  });

  return NextResponse.json({ received: true, topic });
}
