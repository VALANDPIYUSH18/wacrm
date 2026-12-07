import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { decrypt } from '@/lib/whatsapp/encryption';
import { isValidIntegrationProvider } from '@/lib/integrations/providers';

/**
 * POST /api/integrations/sync — Trigger manual catalog/contact sync for a connected provider.
 */
export async function POST(req: Request) {
  try {
    const { supabase, accountId } = await requireRole('admin');
    const body = (await req.json().catch(() => null)) as {
      provider?: string;
    } | null;

    if (!body || !isValidIntegrationProvider(body.provider)) {
      return NextResponse.json({ error: 'Invalid provider' }, { status: 400 });
    }

    const { data: integration, error } = await supabase
      .from('workspace_integrations')
      .select('*')
      .eq('account_id', accountId)
      .eq('provider', body.provider)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!integration) {
      return NextResponse.json(
        { error: `${body.provider} is not connected yet` },
        { status: 404 }
      );
    }

    const token = integration.credentials_encrypted
      ? decrypt(integration.credentials_encrypted as string)
      : '';
    let syncedRecords = 0;

    if (body.provider === 'shopify' && integration.store_domain && token) {
      const res = await fetch(
        `https://${integration.store_domain}/admin/api/2024-10/products.json?limit=50`,
        { headers: { 'X-Shopify-Access-Token': token } }
      );
      if (!res.ok) {
        throw new Error(`Shopify API returned HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        products?: {
          id: number;
          title: string;
          body_html?: string;
          image?: { src?: string };
          variants?: { price?: string; sku?: string }[];
        }[];
      };
      for (const p of json.products ?? []) {
        const v = p.variants?.[0];
        await supabase.from('products').upsert(
          {
            account_id: accountId,
            title: p.title,
            description: p.body_html ? p.body_html.replace(/<[^>]+>/g, '').slice(0, 300) : null,
            price: Number(v?.price ?? 0) || 0,
            sku: v?.sku || `SHOPIFY-${p.id}`,
            image_url: p.image?.src || null,
            is_active: true,
          },
          { onConflict: 'account_id,sku' }
        );
        syncedRecords++;
      }
    } else if (body.provider === 'hubspot' && token) {
      const { data: contacts } = await supabase
        .from('contacts')
        .select('name, email, phone, company')
        .eq('account_id', accountId)
        .limit(25);
      for (const c of contacts ?? []) {
        if (!c.email && !c.phone) continue;
        const res = await fetch('https://api.hubapi.com/crm/v3/objects/contacts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            properties: {
              firstname: c.name || c.phone || 'Contact',
              email: c.email || undefined,
              phone: c.phone || undefined,
              company: c.company || undefined,
            },
          }),
        });
        if (res.ok || res.status === 409) syncedRecords++;
      }
    }

    const nowIso = new Date().toISOString();
    const nextStats = {
      ...(typeof integration.sync_stats === 'object' && integration.sync_stats
        ? integration.sync_stats
        : {}),
      last_batch_count: syncedRecords,
    };

    await Promise.all([
      supabase
        .from('workspace_integrations')
        .update({
          status: 'connected',
          last_synced_at: nowIso,
          sync_stats: nextStats,
          updated_at: nowIso,
        })
        .eq('id', integration.id),
      supabase.from('integration_sync_logs').insert({
        account_id: accountId,
        provider: body.provider,
        event_type: 'manual_sync',
        status: 'success',
        records_processed: syncedRecords,
      }),
    ]);

    return NextResponse.json({
      success: true,
      recordsProcessed: syncedRecords,
      lastSyncedAt: nowIso,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
