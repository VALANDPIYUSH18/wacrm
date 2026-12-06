export interface TeamNote {
  id: string;
  conversationId: string;
  userId: string;
  content: string;
  mentionedUserIds: string[];
  createdAt: string;
}

export function extractMentions(content: string): string[] {
  const matches = content.match(/@([a-zA-Z0-9_-]+)/g);
  if (!matches) return [];
  return Array.from(new Set(matches.map((m) => m.slice(1))));
}

export function formatNotePayload(conversationId: string, userId: string, content: string) {
  const mentionedUserIds = extractMentions(content);
  return {
    conversationId,
    userId,
    content: content.trim(),
    mentionedUserIds,
    createdAt: new Date().toISOString(),
  };
}
