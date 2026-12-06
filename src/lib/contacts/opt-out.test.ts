import { describe, expect, it } from 'vitest';
import {
  filterOptedInContacts,
  isOptInKeyword,
  isOptOutKeyword,
} from './opt-out';

describe('opt-out compliance helpers', () => {
  it('detects standard STOP and UNSUBSCRIBE opt-out keywords', () => {
    expect(isOptOutKeyword('STOP')).toBe(true);
    expect(isOptOutKeyword('unsubscribe!')).toBe(true);
    expect(isOptOutKeyword('Opt Out')).toBe(true);
    expect(isOptOutKeyword('Please stop sending messages later')).toBe(false);
  });

  it('detects START / SUBSCRIBE opt-in keywords', () => {
    expect(isOptInKeyword('START')).toBe(true);
    expect(isOptInKeyword('unstop.')).toBe(true);
    expect(isOptInKeyword('hello')).toBe(false);
  });

  it('filters opted-out contacts from broadcast audiences', () => {
    const { eligible, skippedCount } = filterOptedInContacts([
      { id: '1', opted_out: false },
      { id: '2', opted_out: true },
      { id: '3', opted_out: null },
    ]);
    expect(eligible.map((c) => c.id)).toEqual(['1', '3']);
    expect(skippedCount).toBe(1);
  });
});
