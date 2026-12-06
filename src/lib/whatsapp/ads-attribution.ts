export interface AdAttribution {
  sourceId?: string;
  sourceType?: string;
  sourceUrl?: string;
  headline?: string;
  body?: string;
  mediaType?: string;
  imageUrl?: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  ctwaClid?: string;
  welcomeMessageText?: string;
}

interface WebhookReferral {
  source_id?: string;
  source_type?: string;
  source_url?: string;
  headline?: string;
  body?: string;
  media_type?: string;
  image_url?: string;
  video_url?: string;
  thumbnail_url?: string;
  ctwa_clid?: string;
  welcome_message?: {
    text?: string;
  };
}

interface WebhookMessage {
  referral?: WebhookReferral;
}

interface WebhookValue {
  messages?: WebhookMessage[];
}

interface WebhookChange {
  value?: WebhookValue;
}

interface WebhookEntry {
  changes?: WebhookChange[];
}

interface WebhookPayload {
  entry?: WebhookEntry[];
  referral?: WebhookReferral;
}

export function parseAdAttribution(messageOrBody: unknown): AdAttribution {
  try {
    if (!messageOrBody || typeof messageOrBody !== 'object') return {};
    const obj = messageOrBody as Record<string, unknown>;

    let referral: WebhookReferral | undefined = obj.referral as WebhookReferral | undefined;

    if (!referral && Array.isArray(obj.entry)) {
      const payload = messageOrBody as WebhookPayload;
      referral = payload?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.referral;
    }

    if (!referral || typeof referral !== 'object') return {};

    const welcomeMsg = referral.welcome_message && typeof referral.welcome_message === 'object'
      ? (referral.welcome_message as { text?: unknown })
      : undefined;

    return {
      sourceId: typeof referral.source_id === 'string' ? referral.source_id : undefined,
      sourceType: typeof referral.source_type === 'string' ? referral.source_type : undefined,
      sourceUrl: typeof referral.source_url === 'string' ? referral.source_url : undefined,
      headline: typeof referral.headline === 'string' ? referral.headline : undefined,
      body: typeof referral.body === 'string' ? referral.body : undefined,
      mediaType: typeof referral.media_type === 'string' ? referral.media_type : undefined,
      imageUrl: typeof referral.image_url === 'string' ? referral.image_url : undefined,
      videoUrl: typeof referral.video_url === 'string' ? referral.video_url : undefined,
      thumbnailUrl: typeof referral.thumbnail_url === 'string' ? referral.thumbnail_url : undefined,
      ctwaClid: typeof referral.ctwa_clid === 'string' ? referral.ctwa_clid : undefined,
      welcomeMessageText: welcomeMsg && typeof welcomeMsg.text === 'string' ? welcomeMsg.text : undefined,
    };
  } catch {
    return {};
  }
}
