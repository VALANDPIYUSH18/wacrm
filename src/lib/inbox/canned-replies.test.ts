import { describe, expect, it } from 'vitest';
import {
  filterCannedReplies,
  normalizeShortcut,
  renderCannedReply,
  type CannedReply,
} from './canned-replies';

describe('canned-replies helpers', () => {
  it('normalizes shortcuts by stripping slashes and invalid chars', () => {
    expect(normalizeShortcut('/Pricing List!')).toBe('pricing-list');
    expect(normalizeShortcut('  //bank_details 2026 ')).toBe('bank_details-2026');
  });

  it('interpolates supported contact and agent variables with fallbacks', () => {
    const rendered = renderCannedReply(
      'Hi {{contact.name}}, {{agent.name}} from {{contact.company}} here. Phone: {{contact.phone}} {{unknown}}',
      {
        contactName: 'Aarav',
        agentName: 'Meera',
        contactCompany: 'Ornate Jewels',
        contactPhone: '+919876543210',
      }
    );
    expect(rendered).toBe(
      'Hi Aarav, Meera from Ornate Jewels here. Phone: +919876543210 {{unknown}}'
    );

    expect(renderCannedReply('Hello {{ contact.name }}!')).toBe('Hello there!');
  });

  it('filters replies across shortcut, title, category, and content', () => {
    const sample: CannedReply[] = [
      {
        id: '1',
        account_id: 'a1',
        shortcut: 'pricing',
        title: 'Standard Pricing',
        content: 'Plans start at ₹1,499/mo.',
        category: 'sales',
        created_by: null,
        created_at: '',
        updated_at: '',
      },
      {
        id: '2',
        account_id: 'a1',
        shortcut: 'bank',
        title: 'UPI & Bank Details',
        content: 'Pay via UPI ID ornate@icici',
        category: 'billing',
        created_by: null,
        created_at: '',
        updated_at: '',
      },
    ];

    expect(filterCannedReplies(sample, '/pri').map((r) => r.id)).toEqual(['1']);
    expect(filterCannedReplies(sample, 'icici').map((r) => r.id)).toEqual(['2']);
    expect(filterCannedReplies(sample, '').length).toBe(2);
  });
});
