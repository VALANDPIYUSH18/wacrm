import { NextResponse, after } from 'next/server';
import { verifyMetaWebhookSignature } from '@/lib/whatsapp/webhook-signature';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { decrypt } from '@/lib/whatsapp/encryption';
import {
  parseMetaSocialWebhook,
  sendInstagramPrivateReply,
  sendSocialMessage,
} from '@/lib/channels/meta-social';
import { getSubscriptionStatus } from '@/lib/billing/entitlements';
import { loadAiConfig } from '@/lib/ai/config';
import { buildConversationContext } from '@/lib/ai/context';
import { retrieveKnowledge } from '@/lib/ai/knowledge';
import { generateReply } from '@/lib/ai/generate';
import { buildSystemPrompt } from '@/lib/ai/defaults';

export function handleSocialWebhookVerify(request: Request): Response {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const expected = process.env.META_WEBHOOK_VERIFY_TOKEN?.trim();
  if (mode === 'subscribe' && expected && token === expected && challenge) {
    return new Response(challenge, { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

export async function handleSocialWebhookPost(request: Request): Promise<NextResponse> {
  const rawBody = await request.text();
  const signature = request.headers.get('x-hub-signature-256');
  if (!verifyMetaWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let body: { object?: string };
  try {
    body = JSON.parse(rawBody) as { object?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  // Scope guard (#832): only accept Instagram / Facebook Page webhook objects
  if (body.object && body.object !== 'instagram' && body.object !== 'page') {
    return NextResponse.json({ status: 'ignored', processed: 0 });
  }

  const events = parseMetaSocialWebhook(body);
  if (events.length === 0) {
    return NextResponse.json({ status: 'ok', processed: 0 });
  }

  after(async () => {
    const admin = supabaseAdmin();
    for (const ev of events) {
      try {
        const { data: social } = await admin
          .from('social_channels')
          .select('*')
          .eq('channel', ev.channel)
          .eq('external_account_id', ev.externalAccountId)
          .maybeSingle();

        if (!social) continue;
        const accountId = social.account_id as string;

        const { data: account } = await admin
          .from('accounts')
          .select('owner_user_id')
          .eq('id', accountId)
          .maybeSingle();
        const ownerUserId = (account?.owner_user_id as string | undefined) ?? accountId;

        const idColumn =
          ev.channel === 'instagram' ? 'instagram_scoped_id' : 'messenger_psid';

        let { data: contact } = await admin
          .from('contacts')
          .select('*')
          .eq('account_id', accountId)
          .eq(idColumn, ev.senderId)
          .maybeSingle();

        if (!contact) {
          const insertContact: Record<string, unknown> = {
            account_id: accountId,
            user_id: ownerUserId,
            name: ev.senderUsername ? `@${ev.senderUsername}` : `${ev.channel} user`,
            referral_source: ev.channel === 'instagram' ? 'instagram_dm' : 'messenger',
            [idColumn]: ev.senderId,
          };
          if (ev.channel === 'instagram' && ev.senderUsername) {
            insertContact.instagram_username = ev.senderUsername;
          }
          const { data: created } = await admin
            .from('contacts')
            .insert(insertContact)
            .select('*')
            .single();
          contact = created;
        }
        if (!contact) continue;

        let { data: conversation } = await admin
          .from('conversations')
          .select('*')
          .eq('account_id', accountId)
          .eq('contact_id', contact.id)
          .eq('channel', ev.channel)
          .maybeSingle();

        const nowIso = new Date().toISOString();
        if (!conversation) {
          const { data: createdConv } = await admin
            .from('conversations')
            .insert({
              account_id: accountId,
              user_id: ownerUserId,
              contact_id: contact.id,
              channel: ev.channel,
              channel_thread_id: ev.senderId,
              trigger_source: ev.triggerSource,
              source_comment_id: ev.commentId ?? null,
              status: 'open',
              last_message_text: ev.text,
              last_message_at: nowIso,
              unread_count: 1,
            })
            .select('*')
            .single();
          conversation = createdConv;
        } else {
          await admin
            .from('conversations')
            .update({
              last_message_text: ev.text,
              last_message_at: nowIso,
              trigger_source: ev.triggerSource,
              source_comment_id: ev.commentId ?? conversation.source_comment_id ?? null,
              unread_count: Number(conversation.unread_count ?? 0) + 1,
              updated_at: nowIso,
            })
            .eq('id', conversation.id);
        }
        if (!conversation) continue;

        await admin.from('messages').insert({
          conversation_id: conversation.id,
          sender_type: 'contact',
          content_type: 'text',
          content_text: ev.text,
          channel: ev.channel,
          external_message_id: ev.messageId,
          message_id: ev.messageId,
          status: 'delivered',
        });

        // Respect plan gates before auto-replying
        const sub = await getSubscriptionStatus(admin, accountId);
        const token = decrypt(social.access_token_encrypted as string);

        // 1. Keyword automations (Comment-to-DM / DM keyword match)
        let repliedByRule = false;
        if (sub.hasAutomations) {
          const { data: rules } = await admin
            .from('automations')
            .select('id, trigger_type, trigger_config')
            .eq('account_id', accountId)
            .eq('is_active', true)
            .in('trigger_type', ['keyword_match', 'new_message_received']);

          for (const rule of rules ?? []) {
            const cfg = (rule.trigger_config ?? {}) as { keywords?: string[]; keyword?: string };
            const kws = Array.isArray(cfg.keywords)
              ? cfg.keywords
              : cfg.keyword
                ? [cfg.keyword]
                : [];
            const lower = ev.text.toLowerCase();
            const matched =
              rule.trigger_type === 'new_message_received' ||
              kws.some((k) => k && lower.includes(k.toLowerCase()));
            if (!matched) continue;

            const { data: steps } = await admin
              .from('automation_steps')
              .select('step_type, step_config')
              .eq('automation_id', rule.id)
              .order('step_order', { ascending: true })
              .limit(1);

            const first = steps?.[0];
            if (first?.step_type === 'send_message') {
              const replyText = String(
                (first.step_config as { message?: string; text?: string })?.message ||
                  (first.step_config as { text?: string })?.text ||
                  ''
              ).trim();
              if (replyText) {
                const res =
                  ev.channel === 'instagram' && ev.commentId
                    ? await sendInstagramPrivateReply({
                        accountOrPageId: social.external_account_id as string,
                        commentId: ev.commentId,
                        accessToken: token,
                        text: replyText,
                      })
                    : await sendSocialMessage({
                        channel: ev.channel,
                        accountOrPageId: social.external_account_id as string,
                        recipientId: ev.senderId,
                        accessToken: token,
                        text: replyText,
                      });

                await admin.from('messages').insert({
                  conversation_id: conversation.id,
                  sender_type: 'agent',
                  content_type: 'text',
                  content_text: replyText,
                  channel: ev.channel,
                  external_message_id: res.messageId,
                  message_id: res.messageId,
                  status: 'sent',
                });
                repliedByRule = true;
                break;
              }
            }
          }
        }

        // 2. AI Auto-Reply fallback on DMs/story replies (if enabled on channel + plan)
        if (!repliedByRule && sub.hasAiReplies && social.ai_autoreply_enabled && ev.triggerSource !== 'comment') {
          const aiConfig = await loadAiConfig(admin, accountId);
          if (aiConfig && aiConfig.isActive && aiConfig.autoReplyEnabled) {
            const history = await buildConversationContext(admin, conversation.id);
            if (history.length > 0) {
              const kbChunks = await retrieveKnowledge(
                admin,
                accountId,
                aiConfig,
                ev.text
              ).catch(() => []);
              const reply = await generateReply({
                config: aiConfig,
                systemPrompt: buildSystemPrompt({
                  userPrompt: aiConfig.systemPrompt,
                  mode: 'auto_reply',
                  knowledge: kbChunks,
                }),
                messages: history,
              });
              if (reply.text && !reply.handoff) {
                const res = await sendSocialMessage({
                  channel: ev.channel,
                  accountOrPageId: social.external_account_id as string,
                  recipientId: ev.senderId,
                  accessToken: token,
                  text: reply.text,
                });
                await admin.from('messages').insert({
                  conversation_id: conversation.id,
                  sender_type: 'agent',
                  content_type: 'text',
                  content_text: reply.text,
                  channel: ev.channel,
                  external_message_id: res.messageId,
                  message_id: res.messageId,
                  status: 'sent',
                });
              }
            }
          }
        }
      } catch (err) {
        console.error('[social-webhook] failed to process event:', err);
      }
    }
  });

  return NextResponse.json({ status: 'ok', received: events.length });
}
