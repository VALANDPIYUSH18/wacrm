import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { decrypt } from '@/lib/whatsapp/encryption';
import {
  normalizeStoreDomain,
  verifyWooCommerceSignature,
} from '@/lib/integrations/providers';

/**
 * POST /api/integrations/woocommerce/webhook
 * Receives WooCommerce order webhooks, verifies X-WC-Webhook-Signature,
 * upserts the billing contact, and logs sync telemetry.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const sourceHeader = request.headers.get('x-wc-webhook-source') || '';
  const signatureHeader = request.headers.get('x-wc-webhook-signature');
  const topic = request.headers.get('x-wc-webhook-topic') || 'order.created';

  const storeDomain = normalizeStoreDomain(sourceHeader);
  if (!storeDomain) {
    return NextResponse.json({ error: 'Missing X-WC-Webhook-Source' }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { data: integration } = await admin
    .from('workspace_integrations')
    .select('*')
    .eq('provider', 'woocommerce')
    .eq('store_domain', storeDomain)
    .maybeSingle();

  if (!integration || !integration.webhook_secret_encrypted) {
    return NextResponse.json({ error: 'WooCommerce store not connected' }, { status: 404 });
  }

  const secret = decrypt(integration.webhook_secret_encrypted as string);
  if (!verifyWooCommerceSignature(rawBody, signatureHeader, secret)) {
    return NextResponse.json({ error: 'Invalid WooCommerce signature' }, { status: 401 });
  }

  const payload = JSON.parse(rawBody) as {
    billing?: {
      first_name?: string;
      last_name?: string;
      phone?: string;
      email?: string;
    };
  };

  const accountId = integration.account_id as string;
  const phone = payload.billing?.phone || '';
  const name = [payload.billing?.first_name, payload.billing?.last_name]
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
        email: payload.billing?.email || null,
      },
      { onConflict: 'account_id,phone' }
    );
  }

  await admin.from('integration_sync_logs').insert({
    account_id: accountId,
    provider: 'woocommerce',
    event_type: topic,
    status: 'success',
    records_processed: 1,
  });

  return NextResponse.json({ received: true, topic });
}
