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
    <div className="flex shrink-0 items-center gap-1 border-b px-1.5 py-2 lg:px-[11px]">
      <div
        role="group"
        aria-label="Panneau de droite"
        className="@container grid min-w-0 flex-1 grid-cols-2 gap-0.5 rounded-[9px] bg-foreground/7 p-[3px] dark:bg-muted"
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
                "h-[33px] min-w-0 cursor-pointer gap-[7px] rounded-md border-0 px-1 text-[13px] font-semibold",
                "focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:h-11 @max-[280px]:gap-1",
                active
                  ? "bg-background text-foreground shadow-sm ring-1 ring-border/60 hover:bg-background dark:bg-border dark:shadow-black/40 dark:hover:bg-border"
                  : "text-muted-foreground hover:bg-background/50 hover:text-foreground dark:hover:bg-foreground/5",
              )}
            >
              <Icon aria-hidden="true" className={cn("size-4 @max-[215px]:hidden", active && "text-primary")} />
              {mode ? "Agents IA" : "Propriétés"}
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
