const GRAPH_API_VERSION = 'v21.0';
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

export type SocialChannelType = 'instagram' | 'messenger';

export interface ParsedSocialInboundEvent {
  channel: SocialChannelType;
  externalAccountId: string;
  senderId: string;
  senderUsername?: string;
  messageId: string;
  text: string;
  triggerSource: 'dm' | 'comment' | 'story_reply';
  commentId?: string;
}

/**
 * Normalize incoming Meta Webhook payloads for Instagram (`object === 'instagram'`)
 * and Facebook Messenger (`object === 'page'`), including DMs, Story replies,
 * and Post/Reel comments (Comment-to-DM triggers).
 */
export function parseMetaSocialWebhook(body: unknown): ParsedSocialInboundEvent[] {
  if (!body || typeof body !== 'object') return [];
  const root = body as Record<string, unknown>;
  const obj = root.object;
  if (obj !== 'instagram' && obj !== 'page') return [];

  const channel: SocialChannelType = obj === 'instagram' ? 'instagram' : 'messenger';
  const entries = Array.isArray(root.entry) ? root.entry : [];
  const events: ParsedSocialInboundEvent[] = [];

  for (const rawEntry of entries) {
    if (!rawEntry || typeof rawEntry !== 'object') continue;
    const entry = rawEntry as Record<string, unknown>;
    const accountId = typeof entry.id === 'string' ? entry.id : '';
    if (!accountId) continue;

    // 1. Standard DM / Story reply messaging array
    const messaging = Array.isArray(entry.messaging) ? entry.messaging : [];
    for (const rawMsg of messaging) {
      if (!rawMsg || typeof rawMsg !== 'object') continue;
      const item = rawMsg as Record<string, unknown>;
      const sender = item.sender as { id?: string; username?: string } | undefined;
      const msg = item.message as
        | {
            mid?: string;
            text?: string;
            is_echo?: boolean;
            reply_to?: { story?: { id?: string } };
          }
        | undefined;
      if (!sender?.id || !msg || msg.is_echo) continue;
      const text = typeof msg.text === 'string' ? msg.text.trim() : '';
      if (!text) continue;

      events.push({
        channel,
        externalAccountId: accountId,
        senderId: sender.id,
        senderUsername: sender.username,
        messageId: msg.mid || `social_${Date.now()}_${sender.id}`,
        text,
        triggerSource: msg.reply_to?.story ? 'story_reply' : 'dm',
      });
    }

    // 2. Instagram Post/Reel Comments (Comment-to-DM)
    if (channel === 'instagram') {
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      for (const rawChange of changes) {
        if (!rawChange || typeof rawChange !== 'object') continue;
        const change = rawChange as {
          field?: string;
          value?: {
            id?: string;
            text?: string;
            from?: { id?: string; username?: string };
          };
        };
        if (change.field !== 'comments' || !change.value?.from?.id) continue;
        // Ignore our own comment replies where from.id === entry.id
        if (change.value.from.id === accountId) continue;
        const commentText = typeof change.value.text === 'string' ? change.value.text.trim() : '';
        if (!commentText || !change.value.id) continue;

        events.push({
          channel: 'instagram',
          externalAccountId: accountId,
          senderId: change.value.from.id,
          senderUsername: change.value.from.username,
          messageId: `ig_comment_${change.value.id}`,
          text: commentText,
          triggerSource: 'comment',
          commentId: change.value.id,
        });
      }
    }
  }

  return events;
}

export async function sendSocialMessage(params: {
  channel: SocialChannelType;
  accountOrPageId: string;
  recipientId: string;
  accessToken: string;
  text: string;
}): Promise<{ messageId: string }> {
  const endpoint =
    params.channel === 'instagram'
      ? `${GRAPH_BASE}/${encodeURIComponent(params.accountOrPageId)}/messages`
      : `${GRAPH_BASE}/me/messages`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.accessToken}`,
    },
    body: JSON.stringify({
      recipient: { id: params.recipientId },
      message: { text: params.text },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    message_id?: string;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(
      data.error?.message || `Meta ${params.channel} API error (HTTP ${res.status})`
    );
  }

  return { messageId: data.message_id || `${params.channel}_${Date.now()}` };
}

export async function sendInstagramPrivateReply(params: {
  accountOrPageId: string;
  commentId: string;
  accessToken: string;
  text: string;
}): Promise<{ messageId: string }> {
  const endpoint = `${GRAPH_BASE}/${encodeURIComponent(params.accountOrPageId)}/messages`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.accessToken}`,
    },
    body: JSON.stringify({
      recipient: { comment_id: params.commentId },
      message: { text: params.text },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    message_id?: string;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(data.error?.message || `Instagram private reply failed (${res.status})`);
  }
  return { messageId: data.message_id || `ig_pr_${Date.now()}` };
}
