import { describe, expect, it } from 'vitest';
import {
  isRenderableProductImageUrl,
  normalizeProductImageUrl,
} from './image-url';

describe('isRenderableProductImageUrl', () => {
  it('accepts https, http, and base64 image data URIs', () => {
    expect(isRenderableProductImageUrl('https://cdn.example.com/item.jpg')).toBe(true);
    expect(isRenderableProductImageUrl('http://localhost:3000/item.png')).toBe(true);
    expect(
      isRenderableProductImageUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='),
    ).toBe(true);
  });

  it('rejects relative paths, malformed strings, and unsafe schemes', () => {
    expect(isRenderableProductImageUrl('/ss')).toBe(false);
    expect(isRenderableProductImageUrl('ss')).toBe(false);
    expect(isRenderableProductImageUrl('javascript:alert(1)')).toBe(false);
    expect(isRenderableProductImageUrl('')).toBe(false);
    expect(isRenderableProductImageUrl(null)).toBe(false);
    expect(isRenderableProductImageUrl(undefined)).toBe(false);
  });
});

describe('normalizeProductImageUrl', () => {
  it('returns null without error for empty values', () => {
    expect(normalizeProductImageUrl('')).toEqual({ value: null });
    expect(normalizeProductImageUrl('   ')).toEqual({ value: null });
    expect(normalizeProductImageUrl(null)).toEqual({ value: null });
    expect(normalizeProductImageUrl(undefined)).toEqual({ value: null });
  });

  it('trims valid URLs and rejects invalid ones with an error', () => {
    expect(normalizeProductImageUrl('  https://example.com/a.webp  ')).toEqual({
      value: 'https://example.com/a.webp',
    });
    const invalid = normalizeProductImageUrl('/ss');
    expect(invalid.value).toBeNull();
    expect(invalid.error).toBeTruthy();
  });
});
