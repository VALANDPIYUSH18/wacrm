import { describe, it, expect } from 'vitest';
import { shouldAdoptIncomingContactName } from './preserve-name';

describe('shouldAdoptIncomingContactName', () => {
  it('preserves manually saved CRM contact names against incoming WhatsApp profile names', () => {
    expect(
      shouldAdoptIncomingContactName('Rahul Sharma (VIP)', '+919876543210', '~Rahul')
    ).toBe(false);
  });

  it('upgrades empty or phone-placeholder names when a real WhatsApp name arrives', () => {
    expect(shouldAdoptIncomingContactName('', '+919876543210', 'Rahul')).toBe(true);
    expect(shouldAdoptIncomingContactName(null, '+919876543210', 'Rahul')).toBe(true);
    expect(shouldAdoptIncomingContactName('+919876543210', '+919876543210', 'Rahul')).toBe(true);
    expect(shouldAdoptIncomingContactName('919876543210', '+91 98765 43210', 'Rahul')).toBe(true);
  });

  it('ignores empty incoming names or identical names', () => {
    expect(shouldAdoptIncomingContactName('+919876543210', '+919876543210', '')).toBe(false);
    expect(shouldAdoptIncomingContactName('Rahul', '+919876543210', 'Rahul')).toBe(false);
  });
});
