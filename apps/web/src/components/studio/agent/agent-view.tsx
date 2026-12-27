import { lazy, Suspense, useContext, useState } from "react";
import { StoryStudio } from "../script/story-studio";
import { StudioAnnotationContext } from "./annotations/mode";
import { AgentLoading } from "./loading";
import type { AgentProps } from "./types";
import type { useAgentConversations } from "./use-agent-conversations";

const AgentPanel = lazy(() => import("./panel"));

type Props = Omit<AgentProps, "visible"> & { selection: ReturnType<typeof useAgentConversations> };

export function AgentView({ selection, ...props }: Props) {
  const { conversations, selected, draftId, start, visible } = selection;
  const annotating = useContext(StudioAnnotationContext)?.active;
  const referencing = !!useContext(StoryStudio)?.references && !!conversations;
  const [started, setStarted] = useState(false);
  if (!started && !visible && !annotating && !referencing) return null;
  if (!started) setStarted(true);

  return (
    <aside aria-label="Agent IA" hidden={!visible}
      onClickCapture={event => {
        // Les outils d’annotation sont rendus dans un portail sur le canevas.
        if (event.currentTarget.contains(event.target as Node)) selection.onConversationClick?.();
      }}
      className={visible ? "@container/chat flex min-h-0 min-w-0 flex-col bg-background" : undefined}>
      <Suspense fallback={<AgentLoading />}>
        <AgentPanel {...props} visible={visible} conversations={conversations}
          selected={selected} draftId={draftId} start={start} />
      </Suspense>
    </aside>
  );
}
