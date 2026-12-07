import { describe, expect, it } from 'vitest';
import { parseMetaSocialWebhook } from './meta-social';

describe('parseMetaSocialWebhook', () => {
  it('parses Instagram DM, story reply, and reel comment events', () => {
    const events = parseMetaSocialWebhook({
      object: 'instagram',
      entry: [
        {
          id: 'ig-biz-1',
          messaging: [
            {
              sender: { id: 'ig-user-1', username: 'riya' },
              message: { mid: 'm1', text: 'Price please' },
            },
            {
              sender: { id: 'ig-user-2' },
              message: {
                mid: 'm2',
                text: 'Interested!',
                reply_to: { story: { id: 'story-9' } },
              },
            },
            {
              sender: { id: 'ig-biz-1' },
              message: { mid: 'echo-1', text: 'Ignore echo', is_echo: true },
            },
          ],
          changes: [
            {
              field: 'comments',
              value: {
                id: 'cmt-77',
                text: 'PRICE',
                from: { id: 'ig-user-3', username: 'kunal' },
              },
            },
          ],
        },
      ],
    });

    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({
      channel: 'instagram',
      triggerSource: 'dm',
      senderId: 'ig-user-1',
      text: 'Price please',
    });
    expect(events[1]).toMatchObject({
      channel: 'instagram',
      triggerSource: 'story_reply',
      senderId: 'ig-user-2',
    });
    expect(events[2]).toMatchObject({
      channel: 'instagram',
      triggerSource: 'comment',
      commentId: 'cmt-77',
      text: 'PRICE',
    });
  });

  it('parses Facebook Messenger events and ignores unsupported objects', () => {
    expect(parseMetaSocialWebhook({ object: 'whatsapp_business_account' })).toEqual([]);
    const events = parseMetaSocialWebhook({
      object: 'page',
      entry: [
        {
          id: 'fb-page-1',
          messaging: [
            {
              sender: { id: 'psid-99' },
              message: { mid: 'fb-m1', text: 'COD available?' },
            },
          ],
        },
      ],
    });
    expect(events).toEqual([
      {
        channel: 'messenger',
        externalAccountId: 'fb-page-1',
        senderId: 'psid-99',
        senderUsername: undefined,
        messageId: 'fb-m1',
        text: 'COD available?',
        triggerSource: 'dm',
      },
    ]);
  });
});
