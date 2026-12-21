import { useNavigate } from "@tanstack/react-router";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { createContext, useCallback, useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, type ReactNode } from "react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { NotificationIcon } from "@/components/comics/notification-icon";
import { toast } from "@/components/ui/toast";
import { agentCompletionMessages, agentConversationLink } from "@/lib/comic/agent/notifications";
import type { ConversationKey } from "./types";

type Feed = NonNullable<FunctionReturnType<typeof api.agent.studio.recentCompletions>>;
type AgentPanelView = {
  draftKey: string;
  selected: ConversationKey;
  visible: boolean;
  openConversation: (key: ConversationKey) => void;
};

const AgentPanelContext = createContext<((view: AgentPanelView) => () => void) | null>(null);

export function useAgentPanelView(view: AgentPanelView | undefined) {
  const register = useContext(AgentPanelContext);
  useLayoutEffect(() => {
    if (view) return register?.(view);
  }, [register, view]);
}

export function AgentNotifications({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const feed = useQuery(api.agent.studio.recentCompletions, isAuthenticated ? {} : "skip");
  const navigate = useNavigate();
  const panel = useRef<AgentPanelView | null>(null);
  const seen = useRef<{ ownerId: string; ids: Set<string> } | null>(null);

  const register = useCallback((view: AgentPanelView) => {
    panel.current = view;
    return () => { if (panel.current === view) panel.current = null; };
  }, []);

  const notify = useEffectEvent((completion: Feed["items"][number]) => {
    const { id, status, draftKey, conversationKey, title } = completion;
    const studio = panel.current;
    if (!completion.unread || (studio?.visible && studio.draftKey === draftKey && studio.selected === conversationKey)) return;
    toast.add({
      id: `agent:${id}`,
      type: status === "failed" ? "error" : "info",
      title: agentCompletionMessages[status],
      description: title,
      data: {
        position: "bottom-left",
        icon: status === "failed" ? undefined : <NotificationIcon type={status} />,
      },
      actionProps: {
        children: "Ouvrir",
        onClick: () => {
          const current = panel.current;
          if (current?.draftKey === draftKey) current.openConversation(conversationKey);
          else void navigate(agentConversationLink(completion));
        },
      },
    });
  });

  useEffect(() => {
    if (!isAuthenticated) seen.current = null;
    if (!feed) return;
    const previous = seen.current;
    seen.current = { ownerId: feed.ownerId, ids: new Set(feed.items.map(({ id }) => id)) };
    if (previous?.ownerId !== feed.ownerId) return;
    for (const completion of [...feed.items].reverse()) {
      if (!previous.ids.has(completion.id)) notify(completion);
    }
  }, [feed, isAuthenticated]);

  return <AgentPanelContext.Provider value={register}>{children}</AgentPanelContext.Provider>;
}
