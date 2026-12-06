export type RoutingStrategy = 'round_robin' | 'least_busy';

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface DaySchedule {
  enabled: boolean;
  start: string; // "HH:MM"
  end: string; // "HH:MM"
}

export type BusinessHoursMap = Record<WeekdayKey, DaySchedule>;

export interface RoutingSettings {
  account_id: string;
  auto_assign_enabled: boolean;
  strategy: RoutingStrategy;
  last_assigned_user_id: string | null;
  business_hours_enabled: boolean;
  timezone: string;
  business_hours: BusinessHoursMap;
  out_of_office_message: string;
  sla_first_response_minutes: number;
  csat_enabled: boolean;
  csat_prompt: string;
  updated_at?: string;
}

export const DEFAULT_BUSINESS_HOURS: BusinessHoursMap = {
  mon: { enabled: true, start: '09:00', end: '18:00' },
  tue: { enabled: true, start: '09:00', end: '18:00' },
  wed: { enabled: true, start: '09:00', end: '18:00' },
  thu: { enabled: true, start: '09:00', end: '18:00' },
  fri: { enabled: true, start: '09:00', end: '18:00' },
  sat: { enabled: true, start: '10:00', end: '14:00' },
  sun: { enabled: false, start: '09:00', end: '18:00' },
};

export function defaultRoutingSettings(accountId: string): RoutingSettings {
  return {
    account_id: accountId,
    auto_assign_enabled: false,
    strategy: 'round_robin',
    last_assigned_user_id: null,
    business_hours_enabled: false,
    timezone: 'Asia/Kolkata',
    business_hours: DEFAULT_BUSINESS_HOURS,
    out_of_office_message:
      'Thanks for reaching out! Our team is currently offline and will reply as soon as we are back.',
    sla_first_response_minutes: 15,
    csat_enabled: false,
    csat_prompt:
      'Thanks for chatting with us! Please rate your experience from 1 (Poor) to 5 (Excellent) by replying with a number 1-5.',
  };
}

export interface PickAgentInput {
  strategy: RoutingStrategy;
  eligibleUserIds: string[];
  onlineUserIds?: string[];
  lastAssignedUserId?: string | null;
  openCountsByUserId?: Record<string, number>;
}

/**
 * Choose the next agent for an unassigned conversation.
 * Prefers online agents when any are available, falling back to the full
 * eligible pool so inbound chats aren't left stranded off-hours.
 */
export function pickNextAgent({
  strategy,
  eligibleUserIds,
  onlineUserIds = [],
  lastAssignedUserId = null,
  openCountsByUserId = {},
}: PickAgentInput): string | null {
  if (eligibleUserIds.length === 0) return null;

  const onlineSet = new Set(onlineUserIds);
  const onlinePool = eligibleUserIds.filter((id) => onlineSet.has(id));
  const pool = (onlinePool.length > 0 ? onlinePool : eligibleUserIds).slice().sort();

  if (strategy === 'least_busy') {
    let best = pool[0];
    let bestCount = openCountsByUserId[best] ?? 0;
    for (let i = 1; i < pool.length; i++) {
      const candidate = pool[i];
      const count = openCountsByUserId[candidate] ?? 0;
      if (count < bestCount) {
        best = candidate;
        bestCount = count;
      }
    }
    return best;
  }

  // Round-robin: pick the next sorted ID after lastAssignedUserId, wrapping around.
  if (!lastAssignedUserId) return pool[0];
  const idx = pool.indexOf(lastAssignedUserId);
  if (idx === -1) return pool[0];
  return pool[(idx + 1) % pool.length];
}

const WEEKDAY_FROM_INTL: Record<string, WeekdayKey> = {
  Mon: 'mon',
  Tue: 'tue',
  Wed: 'wed',
  Thu: 'thu',
  Fri: 'fri',
  Sat: 'sat',
  Sun: 'sun',
};

function parseHHMM(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * Evaluate whether `now` falls inside the account's configured business hours
 * in the configured IANA timezone. Returns `true` when business hours are disabled.
 */
export function isWithinBusinessHours(
  settings: Pick<RoutingSettings, 'business_hours_enabled' | 'timezone' | 'business_hours'>,
  now: Date = new Date()
): boolean {
  if (!settings.business_hours_enabled) return true;

  let parts: Intl.DateTimeFormatPart[];
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: settings.timezone || 'UTC',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    parts = fmt.formatToParts(now);
  } catch {
    return true;
  }

  const weekdayRaw = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '0';
  const minStr = parts.find((p) => p.type === 'minute')?.value ?? '0';

  const dayKey = WEEKDAY_FROM_INTL[weekdayRaw];
  if (!dayKey) return true;

  const schedule = settings.business_hours?.[dayKey];
  if (!schedule || !schedule.enabled) return false;

  const startMins = parseHHMM(schedule.start);
  const endMins = parseHHMM(schedule.end);
  if (startMins === null || endMins === null) return true;

  const hour = Number(hourStr) === 24 ? 0 : Number(hourStr);
  const currentMins = hour * 60 + Number(minStr);

  return currentMins >= startMins && currentMins < endMins;
}

export function computeSlaDueAt(
  now: Date,
  slaFirstResponseMinutes: number
): string | null {
  if (!slaFirstResponseMinutes || slaFirstResponseMinutes <= 0) return null;
  return new Date(now.getTime() + slaFirstResponseMinutes * 60_000).toISOString();
}

export type SlaBadgeState =
  | { state: 'ok' | 'warning' | 'breached'; label: string }
  | null;

export function getSlaBadge(
  slaDueAt: string | null | undefined,
  firstAgentReplyAt: string | null | undefined,
  status: string,
  nowMs: number = Date.now()
): SlaBadgeState {
  if (!slaDueAt || firstAgentReplyAt || status === 'closed') return null;

  const dueMs = new Date(slaDueAt).getTime();
  if (Number.isNaN(dueMs)) return null;

  const diffMs = dueMs - nowMs;
  const absMins = Math.max(1, Math.round(Math.abs(diffMs) / 60_000));

  if (diffMs <= 0) {
    return {
      state: 'breached',
      label: absMins >= 60 ? `SLA -${Math.round(absMins / 60)}h` : `SLA -${absMins}m`,
    };
  }

  if (diffMs <= 5 * 60_000) {
    return { state: 'warning', label: `SLA ${absMins}m` };
  }

  return {
    state: 'ok',
    label: absMins >= 60 ? `SLA ${Math.round(absMins / 60)}h` : `SLA ${absMins}m`,
  };
}
