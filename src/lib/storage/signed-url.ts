import type { SupabaseClient } from '@supabase/supabase-js';

const PRIVATE_MEDIA_BUCKETS = new Set(['chat-media', 'flow-media']);

export interface StorageObjectRef {
  bucket: string;
  path: string;
}

/**
 * Parse a Supabase Storage object URL (`/storage/v1/object/(public|sign)/<bucket>/<path>`)
 * when it belongs to one of WACRM's private media buckets.
 */
export function parsePrivateStorageUrl(rawUrl: string): StorageObjectRef | null {
  try {
    const parsed = new URL(rawUrl);
    const match = parsed.pathname.match(
      /^\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/
    );
    if (!match) return null;
    const bucket = decodeURIComponent(match[1]);
    const path = decodeURIComponent(match[2]);
    if (!PRIVATE_MEDIA_BUCKETS.has(bucket) || !path) return null;
    return { bucket, path };
  } catch {
    return null;
  }
}

/**
 * Convert a stored Supabase storage URL in `chat-media` or `flow-media` into a
 * fresh short-lived signed URL so Meta Cloud API can download private media.
 * External HTTPS URLs are returned unchanged.
 */
export async function resolveOutboundMediaUrl(
  rawUrl: string,
  adminClient: SupabaseClient,
  expiresInSeconds = 3600
): Promise<string> {
  const ref = parsePrivateStorageUrl(rawUrl);
  if (!ref) return rawUrl;

  try {
    const storageApi = adminClient?.storage;
    if (!storageApi || typeof storageApi.from !== 'function') {
      return rawUrl;
    }
    const bucketApi = storageApi.from(ref.bucket);
    if (!bucketApi || typeof bucketApi.createSignedUrl !== 'function') {
      return rawUrl;
    }
    const { data, error } = await bucketApi.createSignedUrl(ref.path, expiresInSeconds);
    if (!error && data?.signedUrl) {
      return data.signedUrl;
    }
  } catch (err) {
    console.warn('[storage/signed-url] Failed to mint signed URL:', err);
  }
  return rawUrl;
}
