import type { Contact, Tag } from '@/types';

export type SegmentRule =
  | { field: 'lead_score'; op: 'gte' | 'lte'; value: number }
  | { field: 'opted_out'; op: 'eq'; value: boolean }
  | { field: 'company'; op: 'contains'; value: string }
  | { field: 'tag_id'; op: 'includes'; value: string }
  | { field: 'has_ad_source'; op: 'eq'; value: boolean };

export interface ContactSegment {
  id: string;
  account_id: string;
  name: string;
  description: string | null;
  rules: SegmentRule[];
  created_at: string;
}

export type ContactWithAdAndTags = Contact & {
  tags?: Tag[];
  ad_source_id?: string | null;
};

export function matchesSegmentRules(
  contact: ContactWithAdAndTags,
  rules: SegmentRule[]
): boolean {
  for (const rule of rules) {
    if (rule.field === 'lead_score') {
      const score = contact.lead_score ?? 0;
      if (rule.op === 'gte' && score < rule.value) return false;
      if (rule.op === 'lte' && score > rule.value) return false;
    } else if (rule.field === 'opted_out') {
      if (Boolean(contact.opted_out) !== rule.value) return false;
    } else if (rule.field === 'company') {
      const q = rule.value.trim().toLowerCase();
      if (q && !(contact.company ?? '').toLowerCase().includes(q)) return false;
    } else if (rule.field === 'tag_id') {
      const hasTag = (contact.tags ?? []).some((t) => t.id === rule.value);
      if (!hasTag) return false;
    } else if (rule.field === 'has_ad_source') {
      const hasAd = Boolean(contact.ad_source_id);
      if (hasAd !== rule.value) return false;
    }
  }
  return true;
}

export function getLeadTemperature(score: number | undefined): {
  label: 'Hot' | 'Warm' | 'Cold';
  className: string;
} {
  const s = score ?? 0;
  if (s >= 50) {
    return {
      label: 'Hot',
      className: 'border-rose-500/30 bg-rose-500/10 text-rose-400',
    };
  }
  if (s >= 20) {
    return {
      label: 'Warm',
      className: 'border-amber-500/30 bg-amber-500/10 text-amber-400',
    };
  }
  return {
    label: 'Cold',
    className: 'border-border bg-muted/50 text-muted-foreground',
  };
}
