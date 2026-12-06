import { describe, expect, it } from 'vitest';
import { getLeadTemperature, matchesSegmentRules } from './segments';

describe('smart contact segments & lead scoring', () => {
  const hotAdContact = {
    id: 'c1',
    user_id: 'u1',
    account_id: 'a1',
    phone: '+919876543210',
    company: 'Ornate Jewellers',
    lead_score: 65,
    opted_out: false,
    ad_source_id: 'ad_123',
    tags: [{ id: 't1', user_id: 'u1', name: 'VIP', color: '#f59e0b', created_at: '' }],
    created_at: '',
    updated_at: '',
  };

  it('matches multi-rule smart segments accurately', () => {
    expect(
      matchesSegmentRules(hotAdContact, [
        { field: 'lead_score', op: 'gte', value: 50 },
        { field: 'opted_out', op: 'eq', value: false },
        { field: 'tag_id', op: 'includes', value: 't1' },
        { field: 'has_ad_source', op: 'eq', value: true },
      ])
    ).toBe(true);

    expect(
      matchesSegmentRules(hotAdContact, [
        { field: 'company', op: 'contains', value: 'acme' },
      ])
    ).toBe(false);
  });

  it('classifies lead temperature badges', () => {
    expect(getLeadTemperature(70).label).toBe('Hot');
    expect(getLeadTemperature(25).label).toBe('Warm');
    expect(getLeadTemperature(5).label).toBe('Cold');
  });
});
