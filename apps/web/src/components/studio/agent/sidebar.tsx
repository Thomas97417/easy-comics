import { lazy, Suspense, useContext, useState, type ComponentProps } from "react";
import { StudioAnnotationContext } from "./annotations/mode";
import { cn } from "@/lib/utils";
import { PropertiesPanel } from "../properties-panel";
import { StoryStudio } from "../script/story-studio";
import { AgentLoading } from "./loading";
import { SidebarModes } from "./sidebar-modes";
import type { RegisterReview } from "./types";
import type { useAgentConversations } from "./use-agent-conversations";
import { useStudioIds } from "../studio-ids";

const AgentPanel = lazy(() => import("./panel"));

type Props = ComponentProps<typeof PropertiesPanel> & {
  agent: boolean;
  onMode: (agent: boolean) => void;
  open: boolean;
  onClose: () => void;
  readOnly?: boolean;
  registerReview?: RegisterReview;
  reviewPageId?: string;
  agentConversations: ReturnType<typeof useAgentConversations>;
};

export function StudioSidebar({
  agent, onMode, open, onClose, readOnly, registerReview, reviewPageId, agentConversations, ...props
}: Props) {
  const ids = useStudioIds();
  const annotating = useContext(StudioAnnotationContext)?.active;
  const referencing = !!useContext(StoryStudio)?.references && !!agentConversations.conversations;
  const [started, setStarted] = useState(agent);
  if ((agent || annotating || referencing) && !started) setStarted(true);
  const { conversations, selected, select, draftId, start, activity, visible } = agentConversations;

  return (
    <aside
      id={ids.right}
      aria-label={agent ? "Agent IA" : "Propriétés de la sélection"}
      className={cn(
        "absolute inset-y-0 right-0 z-30 min-h-0 w-80 min-w-0 max-w-full flex-col border-l bg-background shadow-lg lg:static lg:z-auto lg:flex lg:w-auto lg:shadow-none",
        open ? "flex" : "hidden",
      )}
    >
      <SidebarModes agent={agent} activity={activity} onMode={onMode} onClose={onClose} />
      {!agent && (readOnly ? (
        <p className="px-4 py-3 text-xs text-muted-foreground">Appliquez la proposition pour modifier cette page.</p>
      ) : <PropertiesPanel {...props} />)}
      {(agent || started) && (
        <div hidden={!agent} className={agent ? "flex min-h-0 flex-1 flex-col" : undefined}>
          <Suspense fallback={<AgentLoading />}>
            <AgentPanel
              editor={props.editor}
              visible={visible}
              registerReview={registerReview}
              reviewPageId={reviewPageId}
              closePanel={onClose}
              conversations={conversations}
              selected={selected}
              select={select}
              draftId={draftId}
              start={start}
            />
          </Suspense>
        </div>
      )}
    </aside>
  );
}
