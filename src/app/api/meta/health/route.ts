import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { getAccountEntitlements } from '@/lib/billing/entitlements';
import { decrypt } from '@/lib/whatsapp/encryption';
import { verifyPhoneNumber } from '@/lib/whatsapp/meta-api';
import {
  formatMessagingLimitTier,
  normalizeQualityRating,
  probeSocialChannelToken,
} from '@/lib/whatsapp/health';

export const dynamic = 'force-dynamic';

/**
 * GET /api/meta/health
 *
 * Returns a unified diagnostic snapshot of the workspace's:
 *  1. Meta WhatsApp Business health (quality rating, 24h messaging limit tier,
 *     health_status.can_send_message, verified_name, registration state)
 *  2. Connected Facebook Messenger Pages & Instagram Business accounts (live token check)
 *  3. Workspace plan monthly broadcast limit & usage
 */
export async function GET() {
  try {
    const ctx = await getCurrentAccount();

    const [waConfigRes, channelsRes, entitlements] = await Promise.all([
      ctx.supabase
        .from('whatsapp_config')
        .select('phone_number_id, waba_id, access_token, registered_at, status')
        .eq('account_id', ctx.accountId)
        .maybeSingle(),
      ctx.supabase
        .from('social_channels')
        .select(
          'id, channel, external_account_id, handle_or_name, webhook_subscribed, access_token_encrypted, updated_at'
        )
        .eq('account_id', ctx.accountId),
      getAccountEntitlements(ctx.supabase, ctx.accountId),
    ]);

    // 1) WhatsApp / Meta Phone Number Health + Messaging Limit
    let whatsapp: Record<string, unknown> = {
      configured: false,
      connected: false,
      registered: false,
      quality: normalizeQualityRating(null),
      messagingLimit: formatMessagingLimitTier(null),
      canSendMessage: null,
      healthIssues: [],
      phoneNumber: null,
      verifiedName: null,
      error: null,
    };

    const waConfig = waConfigRes.data as
      | {
          phone_number_id: string;
          waba_id?: string | null;
          access_token: string;
          registered_at?: string | null;
        }
      | null;

    if (waConfig) {
      let token: string | null = null;
      let decryptErr: string | null = null;
      try {
        token = decrypt(waConfig.access_token);
      } catch {
        decryptErr = 'Saved token could not be decrypted. Re-save WhatsApp credentials.';
      }

      if (!token) {
        whatsapp = {
          ...whatsapp,
          configured: true,
          registered: Boolean(waConfig.registered_at),
          error: decryptErr,
        };
      } else {
        try {
          const info = await verifyPhoneNumber({
            phoneNumberId: waConfig.phone_number_id,
            accessToken: token,
          });

          const rawTier =
            info.whatsapp_business_manager_messaging_limit ??
            info.messaging_limit_tier ??
            null;

          const healthIssues = (info.health_status?.entities ?? [])
            .flatMap((entity) =>
              (entity.errors ?? []).map((err) => ({
                entityType: entity.entity_type ?? 'ASSET',
                description: err.error_description ?? 'Unknown Meta health warning',
                solution: err.possible_solution ?? null,
              }))
            );

          whatsapp = {
            configured: true,
            connected: true,
            registered: Boolean(waConfig.registered_at),
            quality: normalizeQualityRating(info.quality_rating),
            messagingLimit: formatMessagingLimitTier(rawTier),
            canSendMessage: info.health_status?.can_send_message ?? null,
            healthIssues,
            phoneNumber: info.display_phone_number ?? null,
            verifiedName: info.verified_name ?? null,
            error: null,
          };
        } catch (err) {
          whatsapp = {
            ...whatsapp,
            configured: true,
            connected: false,
            registered: Boolean(waConfig.registered_at),
            error: err instanceof Error ? err.message : 'Meta Graph API check failed',
          };
        }
      }
    }

    // 2) Facebook Messenger & Instagram Channel Token Health
    const channelRows = (channelsRes.data ?? []) as Array<{
      id: string;
      channel: 'instagram' | 'messenger';
      external_account_id: string;
      handle_or_name: string | null;
      webhook_subscribed: boolean;
      access_token_encrypted: string | null;
    }>;

    const socialChannels = await Promise.all(
      channelRows.map(async (row) => {
        if (!row.access_token_encrypted) {
          return {
            id: row.id,
            channel: row.channel,
            externalAccountId: row.external_account_id,
            handleOrName: row.handle_or_name,
            webhookSubscribed: row.webhook_subscribed,
            healthy: false,
            error: 'Access token missing',
          };
        }

        try {
          const token = decrypt(row.access_token_encrypted);
          const probe = await probeSocialChannelToken({
            channel: row.channel,
            externalAccountId: row.external_account_id,
            accessToken: token,
          });
          return {
            id: row.id,
            channel: row.channel,
            externalAccountId: row.external_account_id,
            handleOrName: probe.resolvedName ?? row.handle_or_name,
            webhookSubscribed: row.webhook_subscribed,
            healthy: probe.healthy,
            error: probe.error,
          };
        } catch {
          return {
            id: row.id,
            channel: row.channel,
            externalAccountId: row.external_account_id,
            handleOrName: row.handle_or_name,
            webhookSubscribed: row.webhook_subscribed,
            healthy: false,
            error: 'Token decryption failed',
          };
        }
      })
    );

    return NextResponse.json({
      checkedAt: new Date().toISOString(),
      whatsapp,
      socialChannels,
      planQuota: {
        planTier: entitlements.planTier,
        status: entitlements.status,
        isTrialExpired: entitlements.isTrialExpired,
        currentMonthlyBroadcasts: entitlements.currentMonthlyBroadcasts,
        maxMonthlyBroadcasts: entitlements.maxMonthlyBroadcasts,
        remainingMonthlyBroadcasts: Math.max(
          0,
          entitlements.maxMonthlyBroadcasts - entitlements.currentMonthlyBroadcasts
        ),
        canSendBroadcast: entitlements.canSendBroadcast,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
