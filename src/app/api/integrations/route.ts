import { NextResponse } from 'next/server';
import { getCurrentAccount, requireRole, toErrorResponse } from '@/lib/auth/account';
import { encrypt } from '@/lib/whatsapp/encryption';
import {
  INTEGRATION_PROVIDERS,
  isValidIntegrationProvider,
  normalizeStoreDomain,
} from '@/lib/integrations/providers';

/**
 * GET /api/integrations — List configured store/CRM plugins (viewer+).
 */
export async function GET() {
  try {
    const { supabase, accountId } = await getCurrentAccount();
    const { data, error } = await supabase
      .from('workspace_integrations')
      .select(
        'id, provider, status, store_domain, playbook_config, sync_stats, last_synced_at, updated_at'
      )
      .eq('account_id', accountId);

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({ integrations: [], migrationPending: true });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ integrations: data ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * POST /api/integrations — Connect or update a Shopify/WooCommerce/HubSpot/Zoho integration (admin+).
 */
export async function POST(req: Request) {
  try {
    const { supabase, accountId } = await requireRole('admin');
    const body = (await req.json().catch(() => null)) as {
      provider?: string;
      store_domain?: string;
      credentials?: string;
      webhook_secret?: string;
      playbook_config?: Record<string, boolean>;
    } | null;

    if (!body || !isValidIntegrationProvider(body.provider)) {
      return NextResponse.json({ error: 'Invalid integration provider' }, { status: 400 });
    }

    const domain = body.store_domain ? normalizeStoreDomain(body.store_domain) : null;
    if (!domain) {
      return NextResponse.json(
        { error: `${INTEGRATION_PROVIDERS[body.provider].domainLabel} is required` },
        { status: 400 }
      );
    }

    const { data: existing } = await supabase
      .from('workspace_integrations')
      .select('id, credentials_encrypted, webhook_secret_encrypted')
      .eq('account_id', accountId)
      .eq('provider', body.provider)
      .maybeSingle();

    const rawCreds = body.credentials?.trim() || '';
    if (!rawCreds && !existing?.credentials_encrypted) {
      return NextResponse.json(
        { error: `${INTEGRATION_PROVIDERS[body.provider].tokenLabel} is required` },
        { status: 400 }
      );
    }

    const encryptedCreds = rawCreds
      ? encrypt(rawCreds)
      : (existing!.credentials_encrypted as string);

    const rawWebhookSecret = body.webhook_secret?.trim() || '';
    const encryptedWebhookSecret = rawWebhookSecret
      ? encrypt(rawWebhookSecret)
      : (existing?.webhook_secret_encrypted as string | null) ?? null;

    const { data, error } = await supabase
      .from('workspace_integrations')
      .upsert(
        {
          account_id: accountId,
          provider: body.provider,
          status: 'connected',
          store_domain: domain,
          credentials_encrypted: encryptedCreds,
          webhook_secret_encrypted: encryptedWebhookSecret,
          playbook_config: body.playbook_config ?? {},
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'account_id,provider' }
      )
      .select(
        'id, provider, status, store_domain, playbook_config, sync_stats, last_synced_at, updated_at'
      )
      .single();

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json(
          { error: 'Run migration 043_native_integrations.sql first.' },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ integration: data });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * DELETE /api/integrations?provider=... — Disconnect an integration (admin+).
 */
export async function DELETE(req: Request) {
  try {
    const { supabase, accountId } = await requireRole('admin');
    const url = new URL(req.url);
    const provider = url.searchParams.get('provider');
    if (!isValidIntegrationProvider(provider)) {
      return NextResponse.json({ error: 'Invalid provider' }, { status: 400 });
    }

    const { error } = await supabase
      .from('workspace_integrations')
      .delete()
      .eq('account_id', accountId)
      .eq('provider', provider);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
