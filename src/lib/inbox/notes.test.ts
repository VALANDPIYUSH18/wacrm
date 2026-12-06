import { describe, it, expect } from 'vitest';
import { extractMentions, formatNotePayload } from './notes';

describe('Team Notes & Mentions', () => {
  it('extracts unique mention handles from note content', () => {
    const content = 'Hey @alex and @sarah, please check this lead. Also cc @alex';
    const mentions = extractMentions(content);
    expect(mentions).toEqual(['alex', 'sarah']);
  });

  it('returns empty array when no mentions are present', () => {
    expect(extractMentions('Just a normal note with no handles')).toEqual([]);
  });

  it('formats note payload correctly', () => {
    const payload = formatNotePayload('conv-1', 'user-1', 'Please follow up @manager');
    expect(payload.conversationId).toBe('conv-1');
    expect(payload.userId).toBe('user-1');
    expect(payload.mentionedUserIds).toEqual(['manager']);
    expect(payload.createdAt).toBeDefined();
  });
});
