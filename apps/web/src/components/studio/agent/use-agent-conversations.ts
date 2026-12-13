import { useEffect, useEffectEvent, useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { ConversationKey } from "./types";

export function useAgentConversations(draftKey: string, ready: boolean, visible: boolean, focus?: string | null) {
  const { isAuthenticated } = useConvexAuth();
  const conversations = useQuery(api.agent.studio.conversations, isAuthenticated && ready ? { draftKey } : "skip");
  const markRead = useMutation(api.agent.studio.markCompletionRead);
  const [selection, select] = useState<ConversationKey>(focus ?? undefined);
  const current = conversations?.find((conversation) => conversation.conversationKey === selection) ?? conversations?.[0];
  const selected = current?.conversationKey;
  const viewedId = visible ? current?.completion?.id : undefined;
  useEffect(() => {
    if (focus !== undefined) select(focus ?? undefined);
  }, [focus]);

  const markViewed = useEffectEvent((completionId: string) => {
    if (current?.completion?.unread) {
      void markRead({ draftKey, conversationKey: selected, completionId }).catch(() => undefined);
    }
  });
  useEffect(() => {
    if (viewedId) markViewed(viewedId);
  }, [viewedId, selected, draftKey]);

  return {
    conversations,
    selected,
    select,
    unread: conversations?.some(({ conversationKey, completion }) =>
      completion?.unread && (!visible || conversationKey !== selected),
    ),
  };
}
