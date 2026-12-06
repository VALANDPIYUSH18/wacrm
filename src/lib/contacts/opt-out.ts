const OPT_OUT_KEYWORDS = new Set([
  'stop',
  'stopall',
  'unsubscribe',
  'optout',
  'opt-out',
  'opt out',
  'cancel',
  'end',
  'quit',
]);

const OPT_IN_KEYWORDS = new Set([
  'start',
  'subscribe',
  'optin',
  'opt-in',
  'opt in',
  'unstop',
  'resume',
]);

export function normalizeCommandText(text: string): string {
  return text.trim().toLowerCase().replace(/[.!?]+$/g, '').trim();
}

export function isOptOutKeyword(text: string): boolean {
  const normalized = normalizeCommandText(text);
  return OPT_OUT_KEYWORDS.has(normalized);
}

export function isOptInKeyword(text: string): boolean {
  const normalized = normalizeCommandText(text);
  return OPT_IN_KEYWORDS.has(normalized);
}

export function filterOptedInContacts<T extends { opted_out?: boolean | null }>(
  contacts: T[]
): { eligible: T[]; skippedCount: number } {
  const eligible: T[] = [];
  let skippedCount = 0;
  for (const c of contacts) {
    if (c.opted_out) {
      skippedCount += 1;
    } else {
      eligible.push(c);
    }
  }
  return { eligible, skippedCount };
}
