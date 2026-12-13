import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { ConversationKey, ConversationSummary } from "./types";

const completionMessages = {
  approval: "Découpage à valider",
  ready: "L’agent a terminé",
  answered: "L’agent a répondu",
  failed: "La demande de l’agent a échoué",
};

export function useAgentConversations(draftKey: string, ready: boolean, visible: boolean, openPanel: () => void) {
  const { isAuthenticated } = useConvexAuth();
  const conversations = useQuery(api.agent.studio.conversations, isAuthenticated && ready ? { draftKey } : "skip");
  const markRead = useMutation(api.agent.studio.markCompletionRead);
  const [selection, select] = useState<ConversationKey>();
  const current = conversations?.find((conversation) => conversation.conversationKey === selection) ?? conversations?.[0];
  const selected = current?.conversationKey;
  const viewedId = visible ? current?.completion?.id : undefined;
  const seen = useRef<Map<ConversationKey, string | undefined> | null>(null);

  const notify = useEffectEvent((conversation: ConversationSummary) => {
    const { conversationKey, completion, title } = conversation;
    if (!completion?.unread || (visible && conversationKey === selected)) return;
    const show = completion.status === "failed" ? toast.error : toast.info;
    show(completionMessages[completion.status], {
      id: `agent:${completion.id}`,
      description: title,
      action: {
        label: "Ouvrir",
        onClick: () => {
          select(conversationKey);
          openPanel();
        },
      },
    });
  });

  useEffect(() => {
    if (!isAuthenticated) seen.current = null;
    if (!conversations) return;
    const previous = seen.current;
    seen.current = new Map(conversations.map(({ conversationKey, completion }) => [conversationKey, completion?.id]));
    // The first snapshot restores unread markers. Toasts announce new completions.
    if (!previous) return;
    for (const conversation of conversations) {
      if (previous.get(conversation.conversationKey) !== conversation.completion?.id) notify(conversation);
    }
  }, [conversations, isAuthenticated]);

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
