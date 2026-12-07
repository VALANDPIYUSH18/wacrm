import crypto from 'node:crypto';

export const VOICE_PROVIDER_IDS = ['bolna', 'vapi', 'retell', 'twilio'] as const;
export type VoiceProvider = (typeof VOICE_PROVIDER_IDS)[number];

export const VOICE_CALL_STATUSES = [
  'queued',
  'ringing',
  'in_progress',
  'completed',
  'failed',
  'no_answer',
] as const;
export type VoiceCallStatus = (typeof VOICE_CALL_STATUSES)[number];

export const VOICE_CALL_OUTCOMES = [
  'interested',
  'callback',
  'not_interested',
  'qualified',
  'voicemail',
] as const;
export type VoiceCallOutcome = (typeof VOICE_CALL_OUTCOMES)[number];

export interface VoiceProviderMeta {
  id: VoiceProvider;
  name: string;
  tagline: string;
  bestFor: string;
  idLabel: string;
  idPlaceholder: string;
  keyLabel: string;
  callerIdHint: string;
  docsUrl: string;
}

export const VOICE_PROVIDERS: Record<VoiceProvider, VoiceProviderMeta> = {
  bolna: {
    id: 'bolna',
    name: 'Bolna AI',
    tagline: 'Low-latency Hindi, Hinglish & Indian regional AI voice agents',
    bestFor: 'India (+91) sales qualification, COD confirmation, and EMI reminders',
    idLabel: 'Bolna Agent ID',
    idPlaceholder: 'e.g. 8c2f1a90-...',
    keyLabel: 'Bolna Bearer API Key',
    callerIdHint: 'Verified Indian/global caller number linked in Bolna (+91...)',
    docsUrl: 'https://docs.bolna.ai',
  },
  vapi: {
    id: 'vapi',
    name: 'Vapi',
    tagline: 'Programmable low-latency voice assistants with tool calling & transcripts',
    bestFor: 'Global SaaS demos, appointment booking, and instant web/phone handoff',
    idLabel: 'Vapi Assistant ID',
    idPlaceholder: 'e.g. asst_9f3c...',
    keyLabel: 'Vapi Private API Key',
    callerIdHint: 'Vapi Phone Number ID or E.164 caller number',
    docsUrl: 'https://docs.vapi.ai',
  },
  retell: {
    id: 'retell',
    name: 'Retell AI',
    tagline: 'Enterprise conversational voice agents with realistic turn-taking',
    bestFor: 'High-volume outbound qualification & CRM pipeline sync',
    idLabel: 'Retell Agent ID',
    idPlaceholder: 'e.g. agent_4a2b...',
    keyLabel: 'Retell API Key',
    callerIdHint: 'Retell E.164 Outbound Number (+1... / +91...)',
    docsUrl: 'https://docs.retellai.com',
  },
  twilio: {
    id: 'twilio',
    name: 'Twilio Voice',
    tagline: 'Direct programmable telephony & SIP trunking with custom webhook URLs',
    bestFor: 'Custom voice pipelines, Exotel/Twilio bridges, and verified local DIDs',
    idLabel: 'Account SID (AC...)',
    idPlaceholder: 'e.g. ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    keyLabel: 'Auth Token',
    callerIdHint: 'Purchased Twilio E.164 Caller ID (+1... / +91...)',
    docsUrl: 'https://www.twilio.com/docs/voice',
  },
};

export function isValidVoiceProvider(value: unknown): value is VoiceProvider {
  return typeof value === 'string' && (VOICE_PROVIDER_IDS as readonly string[]).includes(value);
}

export function normalizeE164Phone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  if (hasPlus) return `+${digits}`;
  // Common 10-digit Indian mobile number without country code
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91${digits}`;
  }
  return `+${digits}`;
}

export function normalizeCallStatus(raw?: string | null): VoiceCallStatus {
  const s = (raw ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!s || s === 'queued' || s === 'initiated' || s === 'pending' || s === 'created') {
    return 'queued';
  }
  if (s === 'ringing' || s === 'dialing') {
    return 'ringing';
  }
  if (
    s === 'in_progress' ||
    s === 'ongoing' ||
    s === 'answered' ||
    s === 'active' ||
    s === 'connected' ||
    s === 'call_started' ||
    s === 'started'
  ) {
    return 'in_progress';
  }
  if (
    s === 'completed' ||
    s === 'ended' ||
    s === 'done' ||
    s === 'call_ended' ||
    s === 'call_analyzed' ||
    s === 'finished' ||
    s === 'success'
  ) {
    return 'completed';
  }
  if (
    s === 'no_answer' ||
    s === 'unanswered' ||
    s === 'busy' ||
    s === 'canceled' ||
    s === 'cancelled' ||
    s === 'voicemail' ||
    s === 'timeout'
  ) {
    return 'no_answer';
  }
  if (s === 'failed' || s === 'error' || s === 'rejected') {
    return 'failed';
  }
  return 'completed';
}

export function inferCallOutcome(
  rawOutcome?: string | null,
  summaryOrTranscript?: string | null
): VoiceCallOutcome | null {
  const explicit = (rawOutcome ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if ((VOICE_CALL_OUTCOMES as readonly string[]).includes(explicit)) {
    return explicit as VoiceCallOutcome;
  }

  const text = (summaryOrTranscript ?? '').toLowerCase();
  if (!text) return null;

  if (/\b(voicemail|answering machine|not reachable|switched off)\b/.test(text)) {
    return 'voicemail';
  }
  if (/\b(qualified|ready to buy|booked demo|confirmed order|send payment|send invoice)\b/.test(text)) {
    return 'qualified';
  }
  if (/\b(not interested|do not call|stop calling|wrong number|declined)\b/.test(text)) {
    return 'not_interested';
  }
  if (/\b(call back|callback|call later|busy right now|tomorrow|reschedule)\b/.test(text)) {
    return 'callback';
  }
  if (/\b(interested|wants details|send brochure|send whatsapp|pricing)\b/.test(text)) {
    return 'interested';
  }

  return null;
}

export interface OutboundProviderRequest {
  url: string;
  method: 'POST';
  headers: Record<string, string>;
  bodyString: string;
}

export function buildOutboundProviderRequest(params: {
  provider: VoiceProvider;
  apiKey: string;
  agentOrAssistantId: string;
  toNumber: string;
  callerIdNumber?: string | null;
  systemPrompt?: string | null;
  voiceLanguage?: string | null;
  webhookUrl?: string | null;
  metadata?: Record<string, unknown>;
}): OutboundProviderRequest {
  const recipient = normalizeE164Phone(params.toNumber);

  switch (params.provider) {
    case 'bolna': {
      const payload: Record<string, unknown> = {
        agent_id: params.agentOrAssistantId,
        recipient_phone_number: recipient,
        user_data: params.metadata ?? {},
      };
      if (params.callerIdNumber) payload.from_phone_number = params.callerIdNumber;
      if (params.webhookUrl) payload.webhook_url = params.webhookUrl;
      return {
        url: 'https://api.bolna.ai/call',
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.apiKey}`,
          'Content-Type': 'application/json',
        },
        bodyString: JSON.stringify(payload),
      };
    }

    case 'vapi': {
      const payload: Record<string, unknown> = {
        assistantId: params.agentOrAssistantId,
        customer: { number: recipient },
        metadata: params.metadata ?? {},
      };
      if (params.callerIdNumber) {
        if (params.callerIdNumber.startsWith('+')) {
          payload.phoneNumber = { twilioPhoneNumber: params.callerIdNumber };
        } else {
          payload.phoneNumberId = params.callerIdNumber;
        }
      }
      if (params.systemPrompt || params.voiceLanguage) {
        payload.assistantOverrides = {
          ...(params.voiceLanguage ? { transcriber: { language: params.voiceLanguage } } : {}),
          ...(params.metadata ? { variableValues: params.metadata } : {}),
        };
      }
      return {
        url: 'https://api.vapi.ai/call/phone',
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.apiKey}`,
          'Content-Type': 'application/json',
        },
        bodyString: JSON.stringify(payload),
      };
    }

    case 'retell': {
      const payload: Record<string, unknown> = {
        override_agent_id: params.agentOrAssistantId,
        to_number: recipient,
        metadata: params.metadata ?? {},
      };
      if (params.callerIdNumber) payload.from_number = params.callerIdNumber;
      return {
        url: 'https://api.retellai.com/v2/create-phone-call',
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.apiKey}`,
          'Content-Type': 'application/json',
        },
        bodyString: JSON.stringify(payload),
      };
    }

    case 'twilio': {
      const sid = params.agentOrAssistantId.trim();
      const form = new URLSearchParams();
      form.set('To', recipient);
      if (params.callerIdNumber) form.set('From', params.callerIdNumber);
      if (params.webhookUrl) {
        form.set('StatusCallback', params.webhookUrl);
        form.set('Url', params.webhookUrl);
      }
      const basic = Buffer.from(`${sid}:${params.apiKey}`).toString('base64');
      return {
        url: `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Calls.json`,
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        bodyString: form.toString(),
      };
    }
  }
}

export function extractExternalCallId(
  provider: VoiceProvider,
  responseJson: Record<string, unknown> | null | undefined
): string | null {
  if (!responseJson) return null;
  const candidate =
    provider === 'bolna'
      ? responseJson.execution_id ?? responseJson.call_id ?? responseJson.id
      : provider === 'twilio'
        ? responseJson.sid ?? responseJson.id
        : provider === 'retell'
          ? responseJson.call_id ?? responseJson.id
          : responseJson.id ?? responseJson.call_id;

  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
}

export function verifyVoiceWebhookSecret(
  expectedSecret: string | null | undefined,
  providedSecret: string | null | undefined
): boolean {
  if (!expectedSecret || !providedSecret) return false;
  const a = Buffer.from(expectedSecret);
  const b = Buffer.from(providedSecret);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
