import { describe, expect, it } from 'vitest';
import {
  generateShortCode,
  isValidHttpUrl,
  nextStepDueAt,
  splitAbRecipients,
} from './campaigns';

describe('campaign marketing helpers', () => {
  it('computes drip step due timestamps from delayHours', () => {
    const base = new Date('2026-12-07T10:00:00Z');
    expect(nextStepDueAt(base, 24)).toBe('2026-12-08T10:00:00.000Z');
    expect(nextStepDueAt(base, 0)).toBe('2026-12-07T10:00:00.000Z');
  });

  it('splits recipients into Variant A and Variant B buckets', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const { variantA, variantB } = splitAbRecipients(items, 20);
    expect(variantB).toEqual([1, 2]);
    expect(variantA).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('generates URL-safe short codes and validates target URLs', () => {
    const code = generateShortCode(8);
    expect(code).toMatch(/^[a-z0-9]{8}$/);
    expect(isValidHttpUrl('https://wacrm.tech/pricing')).toBe(true);
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
  });
});
