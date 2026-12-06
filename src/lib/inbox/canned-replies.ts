export interface CannedReply {
  id: string;
  account_id: string;
  shortcut: string;
  title: string;
  content: string;
  category: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CannedReplyVariables {
  contactName?: string | null;
  contactPhone?: string | null;
  contactCompany?: string | null;
  agentName?: string | null;
}

/**
 * Normalize a canned-reply shortcut: strip leading slashes, lowercase,
 * replace spaces with hyphens, and keep only `[a-z0-9_-]`.
 */
export function normalizeShortcut(raw: string): string {
  return raw
    .trim()
    .replace(/^\/+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '');
}

/**
 * Interpolate `{{contact.name}}`, `{{contact.phone}}`, `{{contact.company}}`,
 * and `{{agent.name}}` tokens inside a canned reply template.
 */
export function renderCannedReply(
  template: string,
  vars: CannedReplyVariables = {}
): string {
  const map: Record<string, string> = {
    'contact.name': vars.contactName?.trim() || 'there',
    'contact.phone': vars.contactPhone?.trim() || '',
    'contact.company': vars.contactCompany?.trim() || '',
    'agent.name': vars.agentName?.trim() || 'our team',
  };

  return template.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (full, key) => {
    const normalized = String(key).toLowerCase();
    return normalized in map ? map[normalized] : full;
  });
}

/**
 * Filter canned replies for the composer `/` picker by matching shortcut,
 * title, category, or body text.
 */
export function filterCannedReplies(
  replies: CannedReply[],
  query: string
): CannedReply[] {
  const q = query.trim().replace(/^\/+/, '').toLowerCase();
  if (!q) return replies;
  return replies.filter(
    (r) =>
      r.shortcut.toLowerCase().includes(q) ||
      r.title.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q) ||
      r.content.toLowerCase().includes(q)
  );
}
