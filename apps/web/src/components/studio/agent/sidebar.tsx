import { BotMessageSquare, SlidersHorizontal, X } from "lucide-react";
import { lazy, Suspense, useState, useSyncExternalStore, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PropertiesPanel } from "../properties-panel";
import { IconButton } from "../studio-controls";
import { useAgentPanelView } from "./agent-notifications";
import { UnreadDot } from "./conversation-picker";
import { AgentLoading } from "./loading";
import type { ConversationKey, RegisterReview } from "./types";
import { useAgentConversations } from "./use-agent-conversations";

const AgentPanel = lazy(() => import("./panel"));
const desktopQuery = "(min-width: 1024px)";

function subscribeToDesktop(change: () => void) {
  const media = window.matchMedia?.(desktopQuery);
  media?.addEventListener("change", change);
  return () => media?.removeEventListener("change", change);
}

function isDesktop() {
  return window.matchMedia?.(desktopQuery).matches ?? false;
}

type Props = ComponentProps<typeof PropertiesPanel> & {
  agent: boolean;
  onMode: (agent: boolean) => void;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  reviewing?: boolean;
  registerReview?: RegisterReview;
  reviewPageId?: string;
  conversation?: string | null;
};

export function StudioSidebar({
  agent, onMode, open, onOpen, onClose, reviewing, registerReview, reviewPageId, conversation, ...props
}: Props) {
  const [started, setStarted] = useState(agent);
  if (agent && !started) setStarted(true);
  const desktop = useSyncExternalStore(subscribeToDesktop, isDesktop, () => false);
  const visible = agent && (open || desktop);
  const { draftKey, ready } = props.editor;
  const { conversations, selected, select, unread } = useAgentConversations(
    draftKey, ready, visible, conversation,
  );
  useAgentPanelView(ready ? { draftKey, selected, visible, openConversation } : undefined);

  function openConversation(key: ConversationKey) {
    select(key);
    onMode(true);
    onOpen();
  }

  return (
    <aside
      id="studio-properties"
      aria-label={agent ? "Agents IA" : "Propriétés de la sélection"}
      className={cn(
        "absolute inset-y-0 right-0 z-30 min-h-0 w-80 min-w-0 max-w-full flex-col border-l bg-background shadow-lg lg:static lg:z-auto lg:flex lg:w-auto lg:shadow-none",
        open ? "flex" : "hidden",
      )}
    >
      <div className="flex h-[54px] shrink-0 items-center gap-1 border-b px-3 sm:px-4">
        <div
          className="flex h-full min-w-0 flex-1 items-stretch gap-3 sm:gap-4"
          role="group"
          aria-label="Panneau de droite"
        >
          {([false, true] as const).map((mode) => {
            const Icon = mode ? BotMessageSquare : SlidersHorizontal;
            return (
              <Button
                type="button"
                variant="ghost"
                key={String(mode)}
                aria-pressed={agent === mode}
                onClick={() => onMode(mode)}
                className="h-full border-0 border-b-2 border-transparent px-0 text-[13px] font-semibold text-muted-foreground hover:bg-transparent hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:ring-0 aria-pressed:border-brand aria-pressed:text-foreground dark:hover:bg-transparent"
              >
                <Icon aria-hidden="true" className="size-3.5" />
                {mode ? "Agents IA" : "Propriétés"}
                {mode && unread && <UnreadDot />}
              </Button>
            );
          })}
        </div>
        <IconButton
          label="Fermer le panneau de droite"
          className="size-7 shrink-0 lg:hidden"
          onClick={onClose}
        >
          <X />
        </IconButton>
      </div>
      {!agent && <div className="contents" inert={reviewing}><PropertiesPanel {...props} /></div>}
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
            />
          </Suspense>
        </div>
      )}
    </aside>
  );
}
