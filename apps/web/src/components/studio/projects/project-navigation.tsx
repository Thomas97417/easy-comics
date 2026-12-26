import { createContext, useContext, useLayoutEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useEventCallback } from "@/hooks/use-event-callback";
import type { useAgentConversations } from "../agent/use-agent-conversations";

type Selection = ReturnType<typeof useAgentConversations>;
export type ActiveAgent = Pick<Selection, "selected" | "visible" | "draftId" | "openConversation" | "conversations"> & {
  start: () => void;
  showCanvas: () => void;
};

export const ProjectNavigation = createContext<{
  account: HTMLElement | null;
  register: (agent?: ActiveAgent) => void;
} | null>(null);

// L’éditeur actif garde la main sur les brouillons, les indicateurs du compte et les notifications.
export function ProjectNavigationContent({ selection, onStart, onShowCanvas, children }: {
  selection: Selection;
  onStart: () => void;
  onShowCanvas: () => void;
  children: ReactNode;
}) {
  const navigation = useContext(ProjectNavigation);
  const register = navigation?.register;
  const { selected, visible, draftId, conversations } = selection;
  const start = useEventCallback(onStart);
  const showCanvas = useEventCallback(onShowCanvas);
  const openConversation = useEventCallback(selection.openConversation);
  useLayoutEffect(() => {
    if (!register) return;
    register({ selected, visible, draftId, conversations, openConversation, start, showCanvas });
    return () => register();
  }, [register, selected, visible, draftId, conversations, openConversation, start, showCanvas]);

  return navigation?.account ? createPortal(children, navigation.account) : null;
}
