export interface DripStep {
  id?: string;
  step_order: number;
  delay_hours: number;
  message_text: string;
}

export interface DripCampaign {
  id: string;
  account_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  stop_on_reply: boolean;
  created_at: string;
  steps?: DripStep[];
  active_enrollments?: number;
}

export function nextStepDueAt(from: Date, delayHours: number): string {
  const safeHours = Math.max(0, Number(delayHours) || 0);
  return new Date(from.getTime() + safeHours * 60 * 60 * 1000).toISOString();
}

/**
 * Deterministically split recipients into A/B broadcast buckets according to
 * `splitPercent` (percentage routed to Variant B, clamped 10..90).
 */
export function splitAbRecipients<T>(
  recipients: T[],
  splitPercent: number
): { variantA: T[]; variantB: T[] } {
  const pct = Math.min(90, Math.max(10, Math.round(splitPercent)));
  const bCount = Math.floor((recipients.length * pct) / 100);
  return {
    variantB: recipients.slice(0, bCount),
    variantA: recipients.slice(bCount),
  };
}

const CODE_CHARS = 'abcdefghijkmnopqrstuvwxyz23456789';

export function generateShortCode(length = 7): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
