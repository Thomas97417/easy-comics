import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useAgentPanelView } from "./agent-notifications";
import type { ConversationKey } from "./types";

const desktopQuery = "(min-width: 1024px)";

function subscribeToDesktop(change: () => void) {
  const media = window.matchMedia?.(desktopQuery);
  media?.addEventListener("change", change);
  return () => media?.removeEventListener("change", change);
}

function isDesktop() {
  return window.matchMedia?.(desktopQuery).matches ?? false;
}

type Options = {
  draftKey: string;
  ready: boolean;
  agent: boolean;
  open: boolean;
  focus?: string | null;
  onOpen: () => void;
};

export function useAgentConversations({ draftKey, ready, agent, open, focus, onOpen }: Options) {
  const { isAuthenticated } = useConvexAuth();
  const desktop = useSyncExternalStore(subscribeToDesktop, isDesktop, () => false);
  const visible = agent && (open || desktop);
  const conversations = useQuery(api.agent.studio.conversations, isAuthenticated && ready ? { draftKey } : "skip");
  const markRead = useMutation(api.agent.studio.markCompletionRead);
  const [selection, setSelection] = useState({ draftKey, key: focus ?? undefined });
  const key = selection.draftKey === draftKey ? selection.key : focus ?? undefined;
  const current = conversations?.find((conversation) => conversation.conversationKey === key) ?? conversations?.[0];
  const selected = current?.conversationKey;
  const viewedId = visible ? current?.completion?.id : undefined;
  useEffect(() => {
    if (focus !== undefined) setSelection({ draftKey, key: focus ?? undefined });
  }, [focus, draftKey]);

  function select(key: ConversationKey) {
    setSelection({ draftKey, key });
  }

  function openConversation(key: ConversationKey) {
    select(key);
    onOpen();
  }

  useAgentPanelView(ready ? { draftKey, selected, visible, openConversation } : undefined);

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
    openConversation,
    visible,
    unread: conversations?.some(({ conversationKey, completion }) =>
      completion?.unread && (!visible || conversationKey !== selected),
    ),
  };
}
