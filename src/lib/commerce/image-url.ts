/**
 * Validation and sanitization helpers for product catalog image URLs.
 * Prevents relative paths like "/ss" or unsafe protocols from emitting
 * spurious 404 requests or being stored in `products.image_url`.
 */

const DATA_IMAGE_RE = /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i;

/** Returns true only when `url` is an http(s) URL or a base64 data:image URI. */
export function isRenderableProductImageUrl(
  url: string | null | undefined,
): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;

  if (DATA_IMAGE_RE.test(trimmed)) return true;

  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

/** Validates and trims an incoming `image_url` value before persistence. */
export function normalizeProductImageUrl(input: unknown): {
  value: string | null;
  error?: string;
} {
  if (input === null || input === undefined) {
    return { value: null };
  }
  const trimmed = String(input).trim();
  if (!trimmed) {
    return { value: null };
  }
  if (!isRenderableProductImageUrl(trimmed)) {
    return {
      value: null,
      error:
        'Image URL must be a valid https:// or http:// link, or an uploaded image.',
    };
  }
  return { value: trimmed };
}
