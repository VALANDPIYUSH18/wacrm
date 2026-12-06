'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/hooks/use-auth';

export interface PeerViewer {
  userId: string;
  name: string;
  isTyping: boolean;
}

/**
 * Tracks other teammates currently viewing or typing in the active
 * conversation via Supabase Realtime Presence (`conv-presence:<id>`).
 * Filters out the current user so you only see collision warnings from peers.
 */
export function useConversationPresence(conversationId: string | null): {
  peers: PeerViewer[];
  setTyping: (isTyping: boolean) => void;
} {
  const { user, profile } = useAuth();
  const [peerState, setPeerState] = useState<{
    conversationId: string | null;
    items: PeerViewer[];
  }>({ conversationId: null, items: [] });

  const channelRef = useRef<ReturnType<ReturnType<typeof createClient>['channel']> | null>(null);
  const typingRef = useRef(false);

  const userId = user?.id ?? null;
  const displayName =
    profile?.full_name?.trim() || profile?.email?.split('@')[0] || 'Teammate';

  useEffect(() => {
    if (!conversationId || !userId) {
      return;
    }

    const supabase = createClient();
    const channel = supabase.channel(`conv-presence:${conversationId}`, {
      config: { presence: { key: userId } },
    });
    channelRef.current = channel;
    typingRef.current = false;

    const syncState = () => {
      const state = channel.presenceState<{
        userId: string;
        name: string;
        isTyping?: boolean;
      }>();
      const nextPeers: PeerViewer[] = [];
      for (const [key, presences] of Object.entries(state)) {
        if (key === userId) continue;
        const latest = presences[presences.length - 1];
        if (!latest) continue;
        nextPeers.push({
          userId: key,
          name: latest.name || 'Teammate',
          isTyping: Boolean(latest.isTyping),
        });
      }
      setPeerState({ conversationId, items: nextPeers });
    };

    channel
      .on('presence', { event: 'sync' }, syncState)
      .on('presence', { event: 'join' }, syncState)
      .on('presence', { event: 'leave' }, syncState)
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            userId,
            name: displayName,
            isTyping: false,
          });
        }
      });

    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [conversationId, userId, displayName]);

  const setTyping = useCallback(
    (isTyping: boolean) => {
      if (!channelRef.current || !userId || typingRef.current === isTyping) return;
      typingRef.current = isTyping;
      void channelRef.current.track({
        userId,
        name: displayName,
        isTyping,
      });
    },
    [userId, displayName]
  );

  const peers =
    conversationId && userId && peerState.conversationId === conversationId
      ? peerState.items
      : [];

  return { peers, setTyping };
}
