import type { SupabaseClient } from '@supabase/supabase-js';
import {
  computeSlaDueAt,
  isWithinBusinessHours,
  pickNextAgent,
  type RoutingSettings,
} from './routing';
import { parseCsatReply } from './csat';
import { isOptInKeyword, isOptOutKeyword } from '@/lib/contacts/opt-out';
import { sendTextMessage } from '@/lib/whatsapp/meta-api';

const OOO_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const ONLINE_PRESENCE_WINDOW_MS = 2 * 60 * 1000;

export interface InboundOpsParams {
  admin: SupabaseClient;
  accountId: string;
  conversation: {
    id: string;
    assigned_agent_id?: string | null;
    first_agent_reply_at?: string | null;
    sla_due_at?: string | null;
    last_ooo_sent_at?: string | null;
    csat_awaiting?: boolean | null;
    snoozed_until?: string | null;
  };
  contact: {
    id: string;
    phone: string;
    lead_score?: number | null;
    ad_source_id?: string | null;
  };
  inboundText: string;
  phoneNumberId?: string | null;
  accessToken?: string | null;
}

/**
 * Best-effort Phase 1 inbound conversation operations:
 *  1. Capture CSAT rating if `csat_awaiting` is true and message is a 1-5 rating
 *  2. Auto-assign unassigned conversations via Round-Robin / Least-Busy
 *  3. Stamp SLA due time if missing and `sla_first_response_minutes` > 0
 *  4. Send Out-of-Office reply when outside Business Hours (12h cooldown)
 *
 * Returns `{ csatCaptured: boolean }` so the webhook can optionally skip AI auto-reply
 * when the customer is only answering the post-close CSAT prompt.
 */
export async function handleInboundRoutingAndCsat(
  params: InboundOpsParams
): Promise<{ csatCaptured: boolean }> {
  const { admin, accountId, conversation, contact, inboundText, phoneNumberId, accessToken } =
    params;

  let csatCaptured = false;

  try {
    // 0. Handle STOP / START Opt-Out compliance & wake snoozed conversation
    const nowIso = new Date().toISOString();
    if (inboundText.trim()) {
      if (isOptOutKeyword(inboundText)) {
        await admin
          .from('contacts')
          .update({
            opted_out: true,
            opted_out_at: nowIso,
            opt_out_reason: `Keyword: ${inboundText.trim()}`,
          })
          .eq('id', contact.id);
        await admin
          .from('drip_enrollments')
          .update({ status: 'opted_out', next_run_at: null, updated_at: nowIso })
          .eq('contact_id', contact.id)
          .eq('status', 'active');
      } else if (isOptInKeyword(inboundText)) {
        await admin
          .from('contacts')
          .update({
            opted_out: false,
            opted_out_at: null,
            opt_out_reason: null,
          })
          .eq('id', contact.id);
      } else {
        // Customer replied — stop any active drip campaigns configured with stop_on_reply
        const { data: activeDrips } = await admin
          .from('drip_enrollments')
          .select('id, drip_campaigns!inner(stop_on_reply)')
          .eq('contact_id', contact.id)
          .eq('status', 'active');

        const stopIds = (activeDrips ?? [])
          .filter(
            (d) =>
              (d.drip_campaigns as { stop_on_reply?: boolean } | null)
                ?.stop_on_reply !== false
          )
          .map((d) => d.id as string);
        if (stopIds.length > 0) {
          await admin
            .from('drip_enrollments')
            .update({ status: 'stopped_reply', next_run_at: null, updated_at: nowIso })
            .in('id', stopIds);
        }
      }
    }

    // Bump lead score (+5 per inbound message, +15 if CTWA ad click)
    if (typeof contact.lead_score === 'number') {
      const bonus = contact.ad_source_id && contact.lead_score === 0 ? 15 : 5;
      await admin
        .from('contacts')
        .update({ lead_score: contact.lead_score + bonus })
        .eq('id', contact.id);
    }

    // Wake snoozed conversation when customer replies
    if (conversation.snoozed_until) {
      await admin
        .from('conversations')
        .update({ snoozed_until: null, status: 'open', updated_at: nowIso })
        .eq('id', conversation.id);
    }

    // 1. Capture CSAT reply if awaiting rating
    if (conversation.csat_awaiting && inboundText.trim()) {
      const parsed = parseCsatReply(inboundText);
      if (parsed) {
        const { error: insertErr } = await admin.from('csat_responses').insert({
          account_id: accountId,
          conversation_id: conversation.id,
          contact_id: contact.id,
          agent_user_id: conversation.assigned_agent_id || null,
          rating: parsed.rating,
          feedback: parsed.feedback,
        });

        if (!insertErr) {
          await admin
            .from('conversations')
            .update({ csat_awaiting: false })
            .eq('id', conversation.id);
          csatCaptured = true;
        }
      }
    }

    // 2. Load account routing_settings
    const { data: settingsRow, error: settingsErr } = await admin
      .from('routing_settings')
      .select('*')
      .eq('account_id', accountId)
      .maybeSingle();

    if (settingsErr || !settingsRow) {
      return { csatCaptured };
    }

    const settings = settingsRow as RoutingSettings;
    const convUpdates: Record<string, unknown> = {};

    // 3. Auto-assign if unassigned and enabled
    if (settings.auto_assign_enabled && !conversation.assigned_agent_id) {
      const { data: members } = await admin
        .from('profiles')
        .select('user_id, account_role')
        .eq('account_id', accountId)
        .in('account_role', ['owner', 'admin', 'agent']);

      const eligibleUserIds = (members ?? [])
        .map((m) => m.user_id as string)
        .filter(Boolean);

      if (eligibleUserIds.length > 0) {
        const onlineCutoff = new Date(Date.now() - ONLINE_PRESENCE_WINDOW_MS).toISOString();
        const { data: presenceRows } = await admin
          .from('member_presence')
          .select('user_id')
          .eq('account_id', accountId)
          .eq('status', 'online')
          .gte('last_seen_at', onlineCutoff);

        const onlineUserIds = (presenceRows ?? []).map((p) => p.user_id as string);

        const openCountsByUserId: Record<string, number> = {};
        if (settings.strategy === 'least_busy') {
          const { data: openConvs } = await admin
            .from('conversations')
            .select('assigned_agent_id')
            .eq('account_id', accountId)
            .in('status', ['open', 'pending'])
            .not('assigned_agent_id', 'is', null);

          for (const row of openConvs ?? []) {
            const aid = row.assigned_agent_id as string;
            openCountsByUserId[aid] = (openCountsByUserId[aid] ?? 0) + 1;
          }
        }

        const chosenAgentId = pickNextAgent({
          strategy: settings.strategy,
          eligibleUserIds,
          onlineUserIds,
          lastAssignedUserId: settings.last_assigned_user_id,
          openCountsByUserId,
        });

        if (chosenAgentId) {
          convUpdates.assigned_agent_id = chosenAgentId;
          await admin
            .from('routing_settings')
            .update({ last_assigned_user_id: chosenAgentId })
            .eq('account_id', accountId);
        }
      }
    }

    // 4. Stamp SLA due timestamp if no agent has replied yet and not already stamped
    if (
      settings.sla_first_response_minutes > 0 &&
      !conversation.first_agent_reply_at &&
      !conversation.sla_due_at
    ) {
      const due = computeSlaDueAt(new Date(), settings.sla_first_response_minutes);
      if (due) convUpdates.sla_due_at = due;
    }

    // 5. Business hours Out-of-Office auto-reply
    if (
      !csatCaptured &&
      settings.business_hours_enabled &&
      settings.out_of_office_message?.trim() &&
      phoneNumberId &&
      accessToken &&
      !isWithinBusinessHours(settings, new Date())
    ) {
      const lastOooMs = conversation.last_ooo_sent_at
        ? new Date(conversation.last_ooo_sent_at).getTime()
        : 0;
      if (Date.now() - lastOooMs >= OOO_COOLDOWN_MS) {
        try {
          const sent = await sendTextMessage({
            phoneNumberId,
            accessToken,
            to: contact.phone,
            text: settings.out_of_office_message.trim(),
          });
          await admin.from('messages').insert({
            conversation_id: conversation.id,
            sender_type: 'bot',
            content_type: 'text',
            content_text: settings.out_of_office_message.trim(),
            message_id: sent.messageId,
            status: 'sent',
          });
          convUpdates.last_ooo_sent_at = new Date().toISOString();
        } catch (oooErr) {
          console.warn(
            '[webhook-ops] OOO send failed:',
            oooErr instanceof Error ? oooErr.message : oooErr
          );
        }
      }
    }

    if (Object.keys(convUpdates).length > 0) {
      await admin
        .from('conversations')
        .update(convUpdates)
        .eq('id', conversation.id);
    }
  } catch (err) {
    console.warn(
      '[webhook-ops] non-fatal error:',
      err instanceof Error ? err.message : err
    );
  }

  return { csatCaptured };
}
