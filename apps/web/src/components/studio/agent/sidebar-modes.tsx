import { BotMessageSquare, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { agentCompletionMessages } from "@/lib/comic/agent/notifications";
import { cn } from "@/lib/utils";
import { IconButton } from "../studio-controls";
import { ActivityIcon, type Activity } from "./conversations/activity";

type Props = {
  agent: boolean;
  activity?: Activity;
  onMode: (agent: boolean) => void;
  onClose: () => void;
};

function AgentSignal({ activity }: { activity: Activity }) {
  const label = activity === "working" ? "Génération en cours" : agentCompletionMessages[activity];
  return (
    <span title={label}>
      <ActivityIcon activity={activity} compact />
      <span className="sr-only">{activity === "answered" ? "Nouveau résultat" : label}</span>
    </span>
  );
}

export function SidebarModes({ agent, activity, onMode, onClose }: Props) {
  return (
    <div className="flex shrink-0 items-center gap-1 border-b px-1.5 lg:px-3">
      <div
        role="group"
        aria-label="Panneau de droite"
        className="@container grid min-w-0 flex-1 grid-cols-2 gap-1"
      >
        {([false, true] as const).map((mode) => {
          const Icon = mode ? BotMessageSquare : SlidersHorizontal;
          const active = agent === mode;
          return (
            <Button
              key={String(mode)}
              type="button"
              variant="ghost"
              aria-pressed={active}
              onClick={() => onMode(mode)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                event.preventDefault();
                event.stopPropagation();
                const button = event.currentTarget;
                const other = mode ? button.previousElementSibling : button.nextElementSibling;
                if (other instanceof HTMLElement) other.focus();
                onMode(!mode);
              }}
              className={cn(
                "relative h-[49px] min-w-0 gap-2 border-0 px-1 text-sm font-semibold @max-[280px]:gap-1 @max-[280px]:text-[13px]",
                "hover:bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none dark:hover:bg-transparent",
                active
                  ? "text-foreground after:absolute after:inset-x-1 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon aria-hidden="true" className={cn("size-[17px] @max-[215px]:hidden", active && "text-primary")} />
              {mode ? "Agent IA" : "Propriétés"}
              {mode && activity && <AgentSignal activity={activity} />}
            </Button>
          );
        })}
      </div>
      <IconButton label="Fermer le panneau de droite" className="size-8 pointer-coarse:size-11 lg:hidden" onClick={onClose}>
        <X />
      </IconButton>
    </div>
  );
}
