import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { toast } from "@/components/ui/toast";
import { mainConversation } from "@/lib/comic/agent/notifications";
import { useAgentPanelView } from "./agent-notifications";
import { backgroundActivity } from "./conversations/activity";
import type { ConversationKey, ConversationSummary } from "./types";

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

function useConversationSelection(draftKey: string, conversations: ConversationSummary[] | undefined, focus?: string | null) {
  const navigate = useNavigate({ from: "/atelier" });
  const remember = useMutation(api.agent.studio.selectConversation);
  const [selection, setSelection] = useState<{ draftKey: string; key: ConversationKey }>();
  const saved = conversations?.find((conversation) => conversation.lastSelected) ?? conversations?.[0];
  const local = selection?.draftKey === draftKey ? selection.key : saved?.conversationKey;
  const key = focus === undefined ? local : focus ?? undefined;
  const current = conversations?.find((conversation) => conversation.conversationKey === key) ?? saved;

  function persist(key: ConversationKey) {
    void remember({ draftKey, conversationKey: key }).catch(() => {
      toast.error("Impossible de mémoriser la conversation sélectionnée.");
    });
  }

  // Restore once so a change in another tab cannot switch the open composer.
  const loaded = !!current;
  const missing = loaded && current.conversationKey !== key;
  const restore = useEffectEvent(() => {
    setSelection(current && { draftKey, key: current.conversationKey });
    if (focus === undefined || !current) return;
    if (missing) select(current.conversationKey);
    else persist(key);
  });
  useEffect(() => { restore(); }, [draftKey, focus, loaded, missing]);

  function select(key: ConversationKey) {
    if (focus !== undefined) {
      void navigate({
        search: (previous) => ({ ...previous, conversation: key ?? mainConversation }),
        replace: true,
        resetScroll: false,
      });
      return;
    }
    setSelection({ draftKey, key });
    persist(key);
  }
  return { current, select };
}

export function useAgentConversations({ draftKey, ready, agent, open, focus, onOpen }: Options) {
  const { isAuthenticated } = useConvexAuth();
  const desktop = useSyncExternalStore(subscribeToDesktop, isDesktop, () => false);
  const visible = agent && (open || desktop);
  const conversations = useQuery(api.agent.studio.conversations, isAuthenticated && ready ? { draftKey } : "skip");
  const markRead = useMutation(api.agent.studio.markCompletionRead);
  const { current, select } = useConversationSelection(draftKey, conversations, focus);
  const selected = current?.conversationKey;
  const viewedId = visible ? current?.completion?.id : undefined;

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
    activity: conversations && backgroundActivity(conversations, visible ? current : undefined),
  };
}
