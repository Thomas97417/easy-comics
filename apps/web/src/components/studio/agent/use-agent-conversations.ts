import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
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

function useConversationSelection(draftKey: string, summaries: ConversationSummary[] | undefined, focus?: string | null) {
  const navigate = useNavigate({ from: "/atelier" });
  const remember = useMutation(api.agent.studio.selectConversation);
  const [selection, setSelection] = useState<{ draftKey: string; key: ConversationKey }>();
  const [draft, setDraft] = useState<{ draftKey: string; key: string }>();
  const draftId = draft?.draftKey === draftKey ? draft.key : undefined;
  // The legacy main conversation has no stored thread until it is used.
  const conversations = useMemo(() => summaries?.filter((item) => !item.implicit), [summaries]);
  const implicitOnly = summaries?.length === 1 && summaries[0].implicit;
  const saved = conversations?.find((conversation) => conversation.lastSelected) ?? conversations?.[0];
  const local = selection?.draftKey === draftKey ? selection.key : saved?.conversationKey;
  const key = focus === undefined ? local : focus ?? undefined;
  const created = draftId !== undefined && conversations?.some((item) => item.conversationKey === draftId);
  const composing = draftId !== undefined && !created && key === draftId;
  const current = composing ? undefined : conversations?.find((item) => item.conversationKey === key) ?? saved;
  const selected = composing ? draftId : current?.conversationKey;

  function persist(key: ConversationKey) {
    void remember({ draftKey, conversationKey: key }).catch(() => {
      toast.error("Impossible de mémoriser la conversation sélectionnée.");
    });
  }

  function updateLink(conversation?: string) {
    void navigate({
      search: (previous) => ({ ...previous, conversation }),
      replace: true,
      resetScroll: false,
    });
  }

  function start() {
    const key = draftId ?? crypto.randomUUID();
    if (!draftId) setDraft({ draftKey, key });
    setSelection({ draftKey, key });
    if (focus !== undefined) updateLink();
  }

  function select(key: ConversationKey) {
    if (focus !== undefined) return updateLink(key ?? mainConversation);
    setSelection({ draftKey, key });
    persist(key);
  }

  // Restore once so a change in another tab cannot switch the open composer.
  const loaded = !!current;
  const missing = loaded && current.conversationKey !== key;
  const restore = useEffectEvent(() => {
    if (composing) return;
    if (implicitOnly) return start();
    setSelection(current && { draftKey, key: current.conversationKey });
    if (focus === undefined || !current) return;
    if (missing) select(current.conversationKey);
    else persist(key);
  });
  // Restore before the first click in either sidebar can change the selection.
  useLayoutEffect(() => { restore(); }, [draftKey, focus, loaded, missing, implicitOnly]);

  // The user may have switched conversations while the first message was uploading.
  const finishDraft = useEffectEvent(() => {
    if (selected === draftId) persist(selected);
    setDraft(undefined);
  });
  useEffect(() => { if (created) finishDraft(); }, [created]);
  return { conversations, current, selected, select, draftId: created ? undefined : draftId, start };
}

export function useAgentConversations({ draftKey, ready, agent, open, focus, onOpen }: Options) {
  const { isAuthenticated } = useConvexAuth();
  const desktop = useSyncExternalStore(subscribeToDesktop, isDesktop, () => false);
  const visible = agent && (open || desktop);
  const summaries = useQuery(api.agent.studio.conversations, isAuthenticated && ready ? { draftKey } : "skip");
  const markRead = useMutation(api.agent.studio.markCompletionRead);
  const { conversations, current, selected, select, draftId, start } = useConversationSelection(draftKey, summaries, focus);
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
    current,
    selected,
    select,
    draftId,
    start,
    openConversation,
    visible,
    activity: conversations && backgroundActivity(conversations, visible ? current : undefined),
  };
}
