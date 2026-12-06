import { describe, expect, it } from 'vitest';
import { parseCsatReply, summarizeCsat } from './csat';

describe('csat helpers', () => {
  it('parses valid 1-5 ratings and optional feedback', () => {
    expect(parseCsatReply('5')).toEqual({ rating: 5, feedback: null });
    expect(parseCsatReply('4/5')).toEqual({ rating: 4, feedback: null });
    expect(parseCsatReply('5 - Super fast support!')).toEqual({
      rating: 5,
      feedback: 'Super fast support!',
    });
    expect(parseCsatReply('3 stars')).toEqual({ rating: 3, feedback: null });
    expect(parseCsatReply('3 stars - okay')).toEqual({ rating: 3, feedback: 'okay' });
  });

  it('rejects non-rating numbers and unrelated messages', () => {
    expect(parseCsatReply('500')).toBeNull();
    expect(parseCsatReply('5pm works')).toBeNull();
    expect(parseCsatReply('0')).toBeNull();
    expect(parseCsatReply('6')).toBeNull();
    expect(parseCsatReply('Hi, need an invoice')).toBeNull();
  });

  it('computes average and rating distribution', () => {
    expect(summarizeCsat([5, 4, 5, 3])).toEqual({
      totalResponses: 4,
      averageRating: 4.25,
      distribution: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 2 },
    });
    expect(summarizeCsat([])).toEqual({
      totalResponses: 0,
      averageRating: null,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    });
  });
});
