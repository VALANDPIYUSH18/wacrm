import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { sendMessageToConversation } from '@/lib/whatsapp/send-message';
import { nextStepDueAt } from '@/lib/marketing/campaigns';

/**
 * Cron endpoint (protected by AUTOMATION_CRON_SECRET via `x-cron-secret` header)
 * that drains three time-based CRM queues:
 *   1. Due scheduled messages (`scheduled_messages`)
 *   2. Snoozed conversations whose `snoozed_until` has passed
 *   3. Due drip sequence enrollments (`drip_enrollments`)
 */
export async function GET(request: Request) {
  const expected = process.env.AUTOMATION_CRON_SECRET;
  if (!expected) {
    return NextResponse.json({ error: 'cron not configured' }, { status: 503 });
  }
  const supplied = request.headers.get('x-cron-secret') ?? '';
  const suppliedBuf = Buffer.from(supplied);
  const expectedBuf = Buffer.from(expected);
  if (
    suppliedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(suppliedBuf, expectedBuf)
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = supabaseAdmin();
  const nowIso = new Date().toISOString();

  let sentScheduled = 0;
  let wokeSnoozed = 0;
  let advancedDrips = 0;

  // 1. Drain due scheduled messages
  const { data: dueMsgs } = await admin
    .from('scheduled_messages')
    .select('*')
    .eq('status', 'pending')
    .lte('scheduled_for', nowIso)
    .order('scheduled_for', { ascending: true })
    .limit(50);

  for (const row of dueMsgs ?? []) {
    const { data: claim } = await admin
      .from('scheduled_messages')
      .update({ status: 'sent', sent_at: nowIso })
      .eq('id', row.id)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();
    if (!claim) continue;

    try {
      await sendMessageToConversation(admin, row.account_id as string, {
        conversationId: row.conversation_id as string,
        messageType: 'text',
        contentText: row.content_text as string,
      });
      sentScheduled++;
    } catch (err) {
      await admin
        .from('scheduled_messages')
        .update({
          status: 'failed',
          error_message: err instanceof Error ? err.message : 'Send failed',
        })
        .eq('id', row.id);
    }
  }

  // 2. Wake up snoozed conversations
  const { data: snoozedRows } = await admin
    .from('conversations')
    .select('id')
    .not('snoozed_until', 'is', null)
    .lte('snoozed_until', nowIso)
    .limit(100);

  if (snoozedRows && snoozedRows.length > 0) {
    const ids = snoozedRows.map((r) => r.id as string);
    await admin
      .from('conversations')
      .update({ snoozed_until: null, status: 'open', updated_at: nowIso })
      .in('id', ids);
    wokeSnoozed = ids.length;
  }

  // 3. Advance due drip sequence enrollments
  const { data: dueEnrollments } = await admin
    .from('drip_enrollments')
    .select('*, drip_campaigns!inner(id, is_active)')
    .eq('status', 'active')
    .lte('next_run_at', nowIso)
    .limit(50);

  for (const enr of dueEnrollments ?? []) {
    const campaignActive = (enr.drip_campaigns as { is_active?: boolean } | null)
      ?.is_active;
    if (!campaignActive) continue;

    const { data: contact } = await admin
      .from('contacts')
      .select('id, opted_out')
      .eq('id', enr.contact_id)
      .maybeSingle();

    if (contact?.opted_out) {
      await admin
        .from('drip_enrollments')
        .update({ status: 'opted_out', updated_at: nowIso })
        .eq('id', enr.id);
      continue;
    }

    const { data: steps } = await admin
      .from('drip_steps')
      .select('*')
      .eq('campaign_id', enr.campaign_id)
      .order('step_order', { ascending: true });

    const stepList = steps ?? [];
    const nextStep = stepList[enr.current_step as number];
    if (!nextStep) {
      await admin
        .from('drip_enrollments')
        .update({ status: 'completed', next_run_at: null, updated_at: nowIso })
        .eq('id', enr.id);
      continue;
    }

    if (enr.conversation_id) {
      try {
        await sendMessageToConversation(admin, enr.account_id as string, {
          conversationId: enr.conversation_id as string,
          messageType: 'text',
          contentText: nextStep.message_text as string,
        });
        advancedDrips++;
      } catch (err) {
        console.warn('[inbox/cron] drip step send failed:', err);
      }
    }

    const upcoming = stepList[(enr.current_step as number) + 1];
    if (!upcoming) {
      await admin
        .from('drip_enrollments')
        .update({
          current_step: (enr.current_step as number) + 1,
          status: 'completed',
          next_run_at: null,
          updated_at: nowIso,
        })
        .eq('id', enr.id);
    } else {
      await admin
        .from('drip_enrollments')
        .update({
          current_step: (enr.current_step as number) + 1,
          next_run_at: nextStepDueAt(new Date(), upcoming.delay_hours as number),
          updated_at: nowIso,
        })
        .eq('id', enr.id);
    }
  }

  return NextResponse.json({ sentScheduled, wokeSnoozed, advancedDrips });
}
