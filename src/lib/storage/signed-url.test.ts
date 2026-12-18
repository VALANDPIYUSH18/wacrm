import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parsePrivateStorageUrl, resolveOutboundMediaUrl } from './signed-url';

describe('private storage signed-url helper', () => {
  it('parses public and signed URLs for chat-media and flow-media buckets only', () => {
    expect(
      parsePrivateStorageUrl(
        'https://proj.supabase.co/storage/v1/object/public/chat-media/account-123/photo.png'
      )
    ).toEqual({
      bucket: 'chat-media',
      path: 'account-123/photo.png',
    });

    expect(
      parsePrivateStorageUrl(
        'https://proj.supabase.co/storage/v1/object/sign/flow-media/account-123/doc.pdf?token=abc'
      )
    ).toEqual({
      bucket: 'flow-media',
      path: 'account-123/doc.pdf',
    });

    expect(
      parsePrivateStorageUrl(
        'https://proj.supabase.co/storage/v1/object/public/avatars/u1/avatar.png'
      )
    ).toBeNull();
    expect(parsePrivateStorageUrl('https://cdn.example.com/image.png')).toBeNull();
  });

  it('mints a fresh signed URL for private bucket assets and leaves external URLs untouched', async () => {
    const createSignedUrl = vi.fn().mockResolvedValue({
      data: { signedUrl: 'https://proj.supabase.co/storage/v1/object/sign/chat-media/account-1/a.png?token=xyz' },
      error: null,
    });
    const admin = {
      storage: {
        from: vi.fn().mockReturnValue({ createSignedUrl }),
      },
    } as unknown as SupabaseClient;

    const signed = await resolveOutboundMediaUrl(
      'https://proj.supabase.co/storage/v1/object/public/chat-media/account-1/a.png',
      admin,
      3600
    );
    expect(signed).toContain('/object/sign/chat-media/account-1/a.png?token=xyz');
    expect(createSignedUrl).toHaveBeenCalledWith('account-1/a.png', 3600);

    const external = await resolveOutboundMediaUrl('https://example.com/pic.png', admin);
    expect(external).toBe('https://example.com/pic.png');
  });
});
