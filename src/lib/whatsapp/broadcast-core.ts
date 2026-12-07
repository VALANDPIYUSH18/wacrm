// ============================================================
// Public-API broadcast core.
//
// Splits a broadcast into two phases so the HTTP route can persist +
// acknowledge fast and fan out afterwards (in `after()`):
//
//   createBroadcast()  — validate, resolve contacts, insert the
//                        `broadcasts` row + `broadcast_recipients`
//                        rows (status 'pending'), return a plan.
//   deliverBroadcast() — send each recipient's template via Meta
//                        (phone-variant retry), stamp each recipient
//                        row + the aggregate counts, finalize status.
//
// Recipient rows carry `whatsapp_message_id`, so the inbound webhook's
// status handler (which matches on that column) updates delivered/read
// for API broadcasts exactly as it does for dashboard ones.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';

import { sendTemplateMessage } from '@/lib/whatsapp/meta-api';
import { decrypt } from '@/lib/whatsapp/encryption';
import type { SendTimeParams } from '@/lib/whatsapp/template-send-builder';
import {
  sanitizePhoneForMeta,
  isValidE164,
  phoneVariants,
  isRecipientNotAllowedError,
} from '@/lib/whatsapp/phone-utils';
import { isMessageTemplate } from '@/lib/whatsapp/template-row-guard';
import type { MessageTemplate } from '@/types';
import { findOrCreateContact } from '@/lib/api/v1/contacts';

/** Thrown by createBroadcast on a caller-visible failure; route maps it. */
export class BroadcastError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'BroadcastError';
    this.code = code;
    this.status = status;
  }
}

export interface BroadcastRecipientInput {
  /** E.164 phone. Supports either 'to' or 'phone'. */
  to?: string;
  phone?: string;
  /** Positional body params for the template ({{1}}, {{2}}…). */
  params?: string[];
  /** Structured per-send values (e.g. headerMediaUrl). */
  messageParams?: SendTimeParams;
}

export interface CreateBroadcastParams {
  name?: string | null;
  templateName: string;
  templateLanguage?: string | null;
  recipients: BroadcastRecipientInput[];
}

interface PlannedRecipient {
  recipientRowId: string;
  phone: string;
  params: string[];
  messageParams?: SendTimeParams;
}

export interface BroadcastPlan {
  broadcastId: string;
  templateName: string;
  templateLanguage: string;
  phoneNumberId: string;
  accessToken: string;
  templateRow: MessageTemplate | null;
  planned: PlannedRecipient[];
  /** Phones rejected up front (invalid E.164) — counted as failed. */
  rejected: number;
}

const MAX_RECIPIENTS = 50_000;
const RECIPIENT_INSERT_BATCH = 500;
const WORKER_BATCH_SIZE = 200;

export interface DeliverBroadcastOptions {
  /** Base origin used to chain remaining batches to /api/queues/broadcasts. */
  baseUrl?: string;
  /** Number of recipients processed per worker invocation (default 200). */
  batchSize?: number;
}

/**
 * Validate + persist a broadcast, resolving each recipient to a
 * contact. Returns a plan for {@link deliverBroadcast}. Throws
 * {@link BroadcastError} on bad input / missing config / a malformed
 * template / a DB failure — nothing is sent in this phase.
 */
export async function createBroadcast(
  db: SupabaseClient,
  accountId: string,
  auditUserId: string,
  params: CreateBroadcastParams
): Promise<BroadcastPlan> {
  const { name, templateName, recipients } = params;
  const templateLanguage = params.templateLanguage || 'en_US';

  if (!templateName) {
    throw new BroadcastError('bad_request', "'template_name' is required", 400);
  }
  if (!Array.isArray(recipients) || recipients.length === 0) {
    throw new BroadcastError(
      'bad_request',
      "'recipients' must be a non-empty array of { to, params? }",
      400
    );
  }
  if (recipients.length > MAX_RECIPIENTS) {
    throw new BroadcastError(
      'bad_request',
      `A broadcast is capped at ${MAX_RECIPIENTS} recipients per request; split larger sends`,
      400
    );
  }

  // Config (fail fast + provides the audit trail owner already resolved
  // by the caller). Meta send needs phone_number_id + decrypted token.
  const { data: config, error: configError } = await db
    .from('whatsapp_config')
    .select('*')
    .eq('account_id', accountId)
    .single();
  if (configError || !config) {
    throw new BroadcastError(
      'whatsapp_not_configured',
      'WhatsApp not configured. Please set up your WhatsApp integration first.',
      400
    );
  }
  const accessToken = decrypt(config.access_token);

  // Template row (once) for header/button components; guard a
  // malformed local row rather than N identical opaque failures.
  const { data: rawTemplateRow } = await db
    .from('message_templates')
    .select('*')
    .eq('account_id', accountId)
    .eq('name', templateName)
    .eq('language', templateLanguage)
    .maybeSingle();
  if (rawTemplateRow && !isMessageTemplate(rawTemplateRow)) {
    throw new BroadcastError(
      'template_malformed',
      'Template row is malformed locally — run "Sync from Meta" in Settings to repair it before broadcasting.',
      500
    );
  }
  const templateRow = (rawTemplateRow as MessageTemplate | null) ?? null;

  // Resolve each recipient to a contact. Invalid phones are dropped
  // (counted as rejected) rather than aborting the whole broadcast.
  const resolved: { contactId: string; phone: string; params: string[]; messageParams?: SendTimeParams }[] = [];
  let rejected = 0;
  for (const r of recipients) {
    const rawPhone = typeof r.to === 'string' && r.to.trim() ? r.to : typeof r.phone === 'string' ? r.phone : '';
    const sanitized = sanitizePhoneForMeta(rawPhone);
    if (!isValidE164(sanitized)) {
      rejected++;
      continue;
    }
    const { id } = await findOrCreateContact(db, accountId, auditUserId, {
      phone: sanitized,
    });
    resolved.push({
      contactId: id,
      phone: sanitized,
      params: Array.isArray(r.params)
        ? r.params.filter((p): p is string => typeof p === 'string')
        : [],
      messageParams: r.messageParams,
    });
  }

  // Collapse recipients that resolved to the SAME contact (the caller
  // listed a phone twice, or two numbers fuzzy-matched to one contact).
  // Keep the first occurrence so the contact is messaged once and its
  // params aren't silently overwritten by a later duplicate — and so
  // the row↔params pairing below (keyed by contact_id) is unambiguous.
  const seenContact = new Set<string>();
  let deduped = resolved.filter((r) => {
    if (seenContact.has(r.contactId)) return false;
    seenContact.add(r.contactId);
    return true;
  });

  // Skip contacts who opted out via STOP/UNSUBSCRIBE (best-effort if migration 041 applied)
  if (deduped.length > 0) {
    try {
      const { data: optedOutRows } = await db
        .from('contacts')
        .select('id')
        .in(
          'id',
          deduped.map((r) => r.contactId)
        )
        .eq('opted_out', true);
      if (optedOutRows && optedOutRows.length > 0) {
        const optedOutSet = new Set(optedOutRows.map((o) => o.id as string));
        const before = deduped.length;
        deduped = deduped.filter((r) => !optedOutSet.has(r.contactId));
        rejected += before - deduped.length;
      }
    } catch {
      // Non-fatal if migration 041 isn't applied yet
    }
  }

  if (deduped.length === 0) {
    throw new BroadcastError(
      'bad_request',
      'No recipients had a valid E.164 phone number',
      400
    );
  }

  // Persist the broadcast + its recipients. The count columns
  // (sent/delivered/read/replied/failed) are owned by the DB aggregate
  // trigger (migrations 003/005) and derived purely from
  // broadcast_recipients rows — we deliberately do NOT seed them here
  // (a manual value would be clobbered by the trigger on the first
  // recipient change). `rejected` phones have no recipient row, so they
  // are reported to the caller in the POST response, not in these
  // persisted counts.
  const { data: broadcast, error: bErr } = await db
    .from('broadcasts')
    .insert({
      account_id: accountId,
      user_id: auditUserId,
      name: name || `API broadcast (${templateName})`,
      template_name: templateName,
      template_language: templateLanguage,
      status: 'sending',
      total_recipients: deduped.length,
    })
    .select('id')
    .single();
  if (bErr || !broadcast) {
    console.error('[broadcast-core] create broadcast error:', bErr);
    throw new BroadcastError('internal', 'Failed to create broadcast', 500);
  }

  const recipientRows: { id: string; contact_id: string }[] = [];
  for (let i = 0; i < deduped.length; i += RECIPIENT_INSERT_BATCH) {
    const chunk = deduped.slice(i, i + RECIPIENT_INSERT_BATCH);
    const { data: insertedChunk, error: rErr } = await db
      .from('broadcast_recipients')
      .insert(
        chunk.map((r) => ({
          broadcast_id: broadcast.id,
          contact_id: r.contactId,
          status: 'pending' as const,
        }))
      )
      .select('id, contact_id');
    if (rErr || !insertedChunk) {
      console.error('[broadcast-core] create recipients error:', rErr);
      throw new BroadcastError('internal', 'Failed to create broadcast', 500);
    }
    recipientRows.push(...(insertedChunk as { id: string; contact_id: string }[]));
  }

  // Pair each inserted recipient row back to its phone/params by
  // contact_id — unambiguous now that duplicates are collapsed.
  const byContact = new Map(deduped.map((r) => [r.contactId, r]));
  const planned: PlannedRecipient[] = recipientRows.map((row) => {
    const r = byContact.get(row.contact_id as string)!;
    return {
      recipientRowId: row.id as string,
      phone: r.phone,
      params: r.params,
      messageParams: r.messageParams,
    };
  });

  return {
    broadcastId: broadcast.id,
    templateName,
    templateLanguage,
    phoneNumberId: config.phone_number_id,
    accessToken,
    templateRow,
    planned,
    rejected,
  };
}

async function sendPlannedChunk(
  db: SupabaseClient,
  plan: Pick<
    BroadcastPlan,
    'phoneNumberId' | 'accessToken' | 'templateName' | 'templateLanguage' | 'templateRow'
  >,
  items: PlannedRecipient[]
): Promise<number> {
  let sentCount = 0;
  const CONCURRENCY_LIMIT = 10;

  for (let i = 0; i < items.length; i += CONCURRENCY_LIMIT) {
    const chunk = items.slice(i, i + CONCURRENCY_LIMIT);
    await Promise.all(
      chunk.map(async (recipient) => {
        const variants = phoneVariants(recipient.phone);
        let sentMessageId: string | null = null;
        let lastError: string | null = null;

        for (const variant of variants) {
          try {
            const result = await sendTemplateMessage({
              phoneNumberId: plan.phoneNumberId,
              accessToken: plan.accessToken,
              to: variant,
              templateName: plan.templateName,
              language: plan.templateLanguage,
              template: plan.templateRow ?? undefined,
              params: recipient.params,
              messageParams: recipient.messageParams,
            });
            sentMessageId = result.messageId;
            lastError = null;
            break;
          } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            lastError = message;
            if (!isRecipientNotAllowedError(message)) break;
          }
        }

        if (sentMessageId) {
          sentCount++;
          await db
            .from('broadcast_recipients')
            .update({
              status: 'sent',
              sent_at: new Date().toISOString(),
              whatsapp_message_id: sentMessageId,
              error_message: null,
            })
            .eq('id', recipient.recipientRowId);
        } else {
          await db
            .from('broadcast_recipients')
            .update({
              status: 'failed',
              error_message: lastError || 'Unknown error',
            })
            .eq('id', recipient.recipientRowId);
        }
      })
    );
  }

  return sentCount;
}

async function finalizeBroadcastIfComplete(
  db: SupabaseClient,
  broadcastId: string,
  fallbackSentCount: number
): Promise<boolean> {
  const { count: pendingRemaining } = await db
    .from('broadcast_recipients')
    .select('id', { count: 'exact', head: true })
    .eq('broadcast_id', broadcastId)
    .eq('status', 'pending');

  if ((pendingRemaining ?? 0) > 0) {
    return false;
  }

  const { count: sentCount } = await db
    .from('broadcast_recipients')
    .select('id', { count: 'exact', head: true })
    .eq('broadcast_id', broadcastId)
    .in('status', ['sent', 'delivered', 'read', 'replied']);

  const finalSent = sentCount ?? fallbackSentCount;
  await db
    .from('broadcasts')
    .update({
      status: finalSent > 0 ? 'sent' : 'failed',
      updated_at: new Date().toISOString(),
    })
    .eq('id', broadcastId);
  return true;
}

export async function dispatchWorkerBatch(
  baseUrl: string,
  payload: { broadcastId: string; recipients?: PlannedRecipient[]; batchSize?: number }
): Promise<boolean> {
  const secret =
    process.env.AUTOMATION_CRON_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    '';
  if (!secret) return false;

  try {
    const res = await fetch(`${baseUrl}/api/queues/broadcasts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-cron-secret': secret,
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch (err) {
    console.warn('[broadcast-core] worker chain dispatch failed:', err);
    return false;
  }
}

/**
 * Fan out a {@link BroadcastPlan}. For audiences <= batchSize (default 200),
 * sends all recipients directly inside `after()`. For larger audiences when
 * `baseUrl` and a cron secret are present, delivers the first slice and
 * chains remaining slices to `/api/queues/broadcasts` to avoid serverless timeouts.
 */
export async function deliverBroadcast(
  db: SupabaseClient,
  plan: BroadcastPlan,
  options?: DeliverBroadcastOptions
): Promise<void> {
  let sentCount = 0;
  const batchSize = options?.batchSize ?? WORKER_BATCH_SIZE;
  const shouldChain =
    Boolean(options?.baseUrl) &&
    plan.planned.length > batchSize &&
    Boolean(
      process.env.AUTOMATION_CRON_SECRET?.trim() ||
        process.env.CRON_SECRET?.trim()
    );

  try {
    const head = shouldChain ? plan.planned.slice(0, batchSize) : plan.planned;
    const tail = shouldChain ? plan.planned.slice(batchSize) : [];

    sentCount = await sendPlannedChunk(db, plan, head);

    if (tail.length > 0 && options?.baseUrl) {
      await db
        .from('broadcasts')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', plan.broadcastId);

      const chained = await dispatchWorkerBatch(options.baseUrl, {
        broadcastId: plan.broadcastId,
        recipients: tail,
        batchSize,
      });
      if (chained) {
        return;
      }
      // Fallback: if worker dispatch couldn't fire, continue draining inline
      sentCount += await sendPlannedChunk(db, plan, tail);
    }

    await db
      .from('broadcasts')
      .update({
        status: sentCount > 0 ? 'sent' : 'failed',
        updated_at: new Date().toISOString(),
      })
      .eq('id', plan.broadcastId);
  } catch (err) {
    console.error('[broadcast-core] deliverBroadcast fatal error:', err);
    await db
      .from('broadcasts')
      .update({
        status: sentCount > 0 ? 'sent' : 'failed',
        updated_at: new Date().toISOString(),
      })
      .eq('id', plan.broadcastId);
  }
}

/**
 * Process a single worker batch for an in-flight broadcast (either from passed
 * `recipients` carrying template params, or by reading remaining `'pending'`
 * rows directly from `broadcast_recipients`).
 */
export async function deliverBroadcastBatch(
  db: SupabaseClient,
  params: {
    broadcastId: string;
    recipients?: PlannedRecipient[];
    batchSize?: number;
    baseUrl?: string;
  }
): Promise<{ processed: number; sent: number; remaining: number; completed: boolean }> {
  const batchSize = params.batchSize ?? WORKER_BATCH_SIZE;
  const { data: broadcast } = await db
    .from('broadcasts')
    .select('id, account_id, template_name, template_language, status')
    .eq('id', params.broadcastId)
    .maybeSingle();

  if (!broadcast) {
    return { processed: 0, sent: 0, remaining: 0, completed: true };
  }

  const [{ data: config }, { data: rawTemplateRow }] = await Promise.all([
    db
      .from('whatsapp_config')
      .select('phone_number_id, access_token')
      .eq('account_id', broadcast.account_id)
      .maybeSingle(),
    db
      .from('message_templates')
      .select('*')
      .eq('account_id', broadcast.account_id)
      .eq('name', broadcast.template_name)
      .eq('language', broadcast.template_language || 'en_US')
      .maybeSingle(),
  ]);

  if (!config) {
    await db
      .from('broadcasts')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', params.broadcastId);
    return { processed: 0, sent: 0, remaining: 0, completed: true };
  }

  const accessToken = decrypt(config.access_token as string);
  const templateRow =
    rawTemplateRow && isMessageTemplate(rawTemplateRow)
      ? (rawTemplateRow as MessageTemplate)
      : null;

  let currentBatch: PlannedRecipient[] = [];
  let tail: PlannedRecipient[] = [];

  if (Array.isArray(params.recipients) && params.recipients.length > 0) {
    currentBatch = params.recipients.slice(0, batchSize);
    tail = params.recipients.slice(batchSize);
  } else {
    const { data: pendingRows } = await db
      .from('broadcast_recipients')
      .select('id, contact:contacts(phone)')
      .eq('broadcast_id', params.broadcastId)
      .eq('status', 'pending')
      .limit(batchSize);

    for (const row of pendingRows ?? []) {
      const contact = Array.isArray(row.contact) ? row.contact[0] : row.contact;
      const phone = contact && typeof contact.phone === 'string' ? contact.phone : '';
      if (!phone) continue;
      currentBatch.push({
        recipientRowId: row.id as string,
        phone,
        params: [],
      });
    }
  }

  const sent = await sendPlannedChunk(
    db,
    {
      phoneNumberId: config.phone_number_id as string,
      accessToken,
      templateName: broadcast.template_name as string,
      templateLanguage: (broadcast.template_language as string) || 'en_US',
      templateRow,
    },
    currentBatch
  );

  await db
    .from('broadcasts')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', params.broadcastId);

  if (tail.length > 0 && params.baseUrl) {
    await dispatchWorkerBatch(params.baseUrl, {
      broadcastId: params.broadcastId,
      recipients: tail,
      batchSize,
    });
    return {
      processed: currentBatch.length,
      sent,
      remaining: tail.length,
      completed: false,
    };
  }

  const completed = await finalizeBroadcastIfComplete(db, params.broadcastId, sent);
  return {
    processed: currentBatch.length,
    sent,
    remaining: completed ? 0 : 1,
    completed,
  };
}

/**
 * Cron recovery helper: finds stalled `'sending'` broadcasts untouched for >2 mins
 * and drains one batch of `'pending'` recipients per broadcast.
 */
export async function drainStalledBroadcasts(db: SupabaseClient): Promise<number> {
  const cutoffIso = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const { data: stalled } = await db
    .from('broadcasts')
    .select('id')
    .eq('status', 'sending')
    .lte('updated_at', cutoffIso)
    .limit(5);

  let processedBroadcasts = 0;
  for (const row of stalled ?? []) {
    await deliverBroadcastBatch(db, { broadcastId: row.id as string });
    processedBroadcasts++;
  }
  return processedBroadcasts;
}
