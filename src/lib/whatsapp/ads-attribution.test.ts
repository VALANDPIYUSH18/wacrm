import { describe, it, expect } from 'vitest';
import { parseAdAttribution } from './ads-attribution';

describe('Click-to-WhatsApp Ads Attribution (Phase 6 Tests)', () => {
  it('1. Complete Meta ad referral', () => {
    const payload = {
      referral: {
        source_url: 'https://fb.me/example',
        source_id: '120226305854810726',
        source_type: 'ad',
        body: 'Special offer for customers',
        headline: 'Summer Sale',
        media_type: 'image',
        image_url: 'https://example.com/image.jpg',
        ctwa_clid: 'example-click-id',
        welcome_message: { text: 'Hello!' },
      },
    };
    const res = parseAdAttribution(payload);
    expect(res).toEqual({
      sourceId: '120226305854810726',
      sourceType: 'ad',
      sourceUrl: 'https://fb.me/example',
      headline: 'Summer Sale',
      body: 'Special offer for customers',
      mediaType: 'image',
      imageUrl: 'https://example.com/image.jpg',
      ctwaClid: 'example-click-id',
      welcomeMessageText: 'Hello!',
    });
  });

  it('2. Post referral', () => {
    const payload = {
      referral: {
        source_url: 'https://fb.me/post-1',
        source_id: '99887766',
        source_type: 'post',
        headline: 'Organic Update',
      },
    };
    const res = parseAdAttribution(payload);
    expect(res).toEqual({
      sourceId: '99887766',
      sourceType: 'post',
      sourceUrl: 'https://fb.me/post-1',
      headline: 'Organic Update',
    });
  });

  it('3. Missing referral', () => {
    expect(parseAdAttribution({})).toEqual({});
  });

  it('4. Null referral', () => {
    expect(parseAdAttribution({ referral: null })).toEqual({});
    expect(parseAdAttribution(null)).toEqual({});
  });

  it('5. Missing source_id', () => {
    const payload = {
      referral: {
        source_type: 'ad',
        headline: 'No ID Sale',
      },
    };
    expect(parseAdAttribution(payload)).toEqual({
      sourceId: undefined,
      sourceType: 'ad',
      headline: 'No ID Sale',
    });
  });

  it('6. Missing ctwa_clid', () => {
    const payload = {
      referral: {
        source_id: '123',
        source_type: 'ad',
      },
    };
    expect(parseAdAttribution(payload)).toEqual({
      sourceId: '123',
      sourceType: 'ad',
    });
  });

  it('7. Image referral', () => {
    const payload = {
      referral: {
        media_type: 'image',
        image_url: 'https://img.com/a.jpg',
      },
    };
    expect(parseAdAttribution(payload)).toEqual({
      mediaType: 'image',
      imageUrl: 'https://img.com/a.jpg',
    });
  });

  it('8. Video referral', () => {
    const payload = {
      referral: {
        media_type: 'video',
        video_url: 'https://vid.com/a.mp4',
        thumbnail_url: 'https://vid.com/thumb.jpg',
      },
    };
    expect(parseAdAttribution(payload)).toEqual({
      mediaType: 'video',
      videoUrl: 'https://vid.com/a.mp4',
      thumbnailUrl: 'https://vid.com/thumb.jpg',
    });
  });

  it('9. Missing media information', () => {
    const payload = {
      referral: {
        source_id: '123',
        source_type: 'ad',
      },
    };
    expect(parseAdAttribution(payload)).toEqual({
      sourceId: '123',
      sourceType: 'ad',
    });
  });

  it('10. Malformed referral payload', () => {
    expect(parseAdAttribution({ referral: 'not-an-object' })).toEqual({});
    expect(parseAdAttribution({ entry: 'invalid' })).toEqual({});
  });

  it('11. Direct message parsing', () => {
    const message = {
      from: '123456789',
      referral: {
        source_id: 'direct-123',
        source_type: 'ad',
      },
    };
    expect(parseAdAttribution(message)).toEqual({
      sourceId: 'direct-123',
      sourceType: 'ad',
    });
  });

  it('12. Full webhook payload parsing', () => {
    const webhook = {
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    referral: {
                      source_id: 'webhook-src-123',
                      source_type: 'ad',
                      headline: 'Full Payload Ad',
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    expect(parseAdAttribution(webhook)).toEqual({
      sourceId: 'webhook-src-123',
      sourceType: 'ad',
      headline: 'Full Payload Ad',
    });
  });
});
