import { ArrowLeftRight, Check, ChevronDown, Columns2, Eye, MessageCircle, PanelsTopLeft, Waypoints } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { agentCompletionMessages } from "@/lib/comic/agent/notifications";
import { ActivityIcon, type Activity } from "../agent/conversations/activity";
import { IconButton, StudioMenu } from "../studio-controls";
import type { StudioViews } from "./use-studio-views";

const tabs = [
  { id: "chat", label: "Agent IA", Icon: MessageCircle },
  { id: "canvas", label: "Planches", Icon: PanelsTopLeft },
  { id: "script", label: "Trame", Icon: Waypoints },
  { id: "preview", label: "Aperçu", Icon: Eye },
] as const;

function SplitControls({ views }: { views: StudioViews }) {
  const { left, main, single, pin } = views;
  if (!views.canSplit) return null;
  return (
    <div className="flex shrink-0 items-center border-l pl-2">
      <IconButton label={left ? "Quitter la vue partagée" : "Scinder la vue"} aria-pressed={!!left}
        title={left ? "Garder la vue de droite" : "Afficher deux vues côte à côte"}
        onClick={() => left ? single(main) : pin("chat")}>
        <Columns2 className="size-[17px]" />
      </IconButton>
      <DropdownMenu>
        <DropdownMenuTrigger render={<IconButton label="Options de la vue partagée" className="w-5" />}>
          <ChevronDown className="size-3.5" />
        </DropdownMenuTrigger>
        <StudioMenu align="end" className="min-w-48">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Afficher à gauche</DropdownMenuLabel>
            {tabs.map(({ id, label, Icon }) => (
              <DropdownMenuItem key={id} onClick={() => pin(id)}>
                <Icon /> {label}{left === id && <Check className="ml-auto text-primary" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          {left && <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => pin(main)}><ArrowLeftRight /> Permuter les vues</DropdownMenuItem>
            <DropdownMenuItem onClick={() => single(left)}>Garder la vue de gauche</DropdownMenuItem>
            <DropdownMenuItem onClick={() => single(main)}>Garder la vue de droite</DropdownMenuItem>
          </>}
        </StudioMenu>
      </DropdownMenu>
    </div>
  );
}

export function ViewTabs({ views, activity }: { views: StudioViews; activity?: Activity }) {
  return (
    <div className="flex shrink-0 items-center gap-2 @max-[850px]/studio:order-last @max-[850px]/studio:w-full @max-[850px]/studio:justify-center">
      <div role="group" aria-label="Vues du projet" className="flex min-w-0 items-center gap-1"
        onKeyDown={event => {
          if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
          event.preventDefault();
          const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
          const index = buttons.indexOf(event.target as HTMLButtonElement);
          const next = buttons[(index + buttons.length + (event.key === "ArrowRight" ? 1 : -1)) % buttons.length];
          next?.focus();
          next?.click();
        }}>
        {tabs.map(({ id, label, Icon }) => {
          const pinned = views.left === id;
          const active = views.showing(id);
          const status = id === "chat" && activity;
          const hint = pinned ? "Afficher uniquement " + label : views.left ? "Afficher à droite · " + label : label;
          return (
            <Button key={id} type="button" variant="ghost" title={hint} aria-pressed={active}
              onClick={() => pinned ? views.single(id) : views.reveal(id)}
              className={cn(
                "relative h-8 gap-1.5 rounded-lg border-0 px-2 text-[13px] font-medium text-muted-foreground hover:text-foreground",
                "@min-[1070px]/studio:px-3 @max-[385px]/studio:text-xs @max-[385px]/studio:px-1.5",
                active && "bg-muted text-foreground dark:bg-muted dark:hover:bg-muted",
              )}>
              <Icon aria-hidden="true" className={cn("size-4 @max-[400px]/studio:hidden", active && "text-primary")} />
              {label}
              {pinned && <span aria-hidden="true" className="absolute bottom-0 left-2 h-0.5 w-4 rounded-full bg-brand" />}
              {status && <span title={status === "working" ? "Génération en cours" : agentCompletionMessages[status]}>
                <ActivityIcon activity={status} compact />
                <span className="sr-only">{status === "working" ? "Génération en cours" :
                  status === "answered" ? "Nouveau résultat" : agentCompletionMessages[status]}</span>
              </span>}
            </Button>
          );
        })}
      </div>
      <SplitControls views={views} />
    </div>
  );
}
