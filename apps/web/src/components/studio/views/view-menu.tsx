import { ArrowLeftRight, Check, ChevronDown, Eye, Maximize, MessageCircle, Minimize, PanelRight, Plus, SlidersHorizontal, SquarePen, Waypoints, X } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { viewOrder, type StudioView } from "@/lib/comic/studio-views";
import { cn } from "@/lib/utils";
import { IconButton, StudioMenu } from "../studio-controls";
import type { StudioViews } from "./use-studio-views";

function Planches({ className }: ComponentProps<"img">) {
  return <img src="/trame.svg" alt="" draggable={false} width={16} height={14} className={cn("shrink-0 object-contain", className)} />;
}

export const viewInfo = {
  chat: { label: "Agent IA", Icon: MessageCircle },
  canvas: { label: "Planches", Icon: Planches },
  script: { label: "Trame", Icon: Waypoints },
  preview: { label: "Aperçu", Icon: Eye },
};

function ViewChoices({ current, choose }: { current: StudioView | undefined; choose: (id: StudioView) => void }) {
  return viewOrder.map(id => {
    const { Icon, label } = viewInfo[id];
    return (
      <DropdownMenuItem key={id} onClick={() => choose(id)}>
        <Icon /> {label}{current === id && <Check className="ml-auto text-primary" />}
      </DropdownMenuItem>
    );
  });
}

export function AddView({ views, onStart }: { views: StudioViews; onStart: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<IconButton label="Ouvrir un onglet" className="size-7 rounded-lg hover:text-foreground" />}>
        <Plus className="size-[17px]" />
      </DropdownMenuTrigger>
      <StudioMenu align="start" className="min-w-52 rounded-xl">
        <DropdownMenuItem onClick={onStart}><SquarePen /> Nouvelle conversation</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>{views.left ? "Afficher à droite" : "Ouvrir une vue"}</DropdownMenuLabel>
          <ViewChoices current={views.main} choose={id => id === views.left ? views.pin(views.main) : views.reveal(id)} />
        </DropdownMenuGroup>
        {views.tabs.length > 1 && <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => views.dismiss(views.main)}>
            <X /> Fermer l’onglet {viewInfo[views.main].label}
          </DropdownMenuItem>
        </>}
      </StudioMenu>
    </DropdownMenu>
  );
}

export function SplitMenu({ views }: { views: StudioViews }) {
  const { left, main, single, pin } = views;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<IconButton label="Options de la vue partagée"
        className={cn("rounded-lg hover:text-foreground", !left && "w-6 rounded-l-none rounded-r-full pr-1.5")} />}>
        {left ? <SlidersHorizontal /> : <ChevronDown className="size-3.5" />}
      </DropdownMenuTrigger>
      <StudioMenu align="end" className="min-w-52 rounded-xl">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Afficher à gauche</DropdownMenuLabel>
          <ViewChoices current={left} choose={pin} />
        </DropdownMenuGroup>
        {left && <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => pin(main)}><ArrowLeftRight /> Permuter les vues</DropdownMenuItem>
          <DropdownMenuItem onClick={() => views.maximize(left)}><Maximize /> Agrandir la vue de gauche</DropdownMenuItem>
          <DropdownMenuItem onClick={() => single(left)}>Garder la vue de gauche</DropdownMenuItem>
          <DropdownMenuItem onClick={() => single(main)}>Garder la vue de droite</DropdownMenuItem>
        </>}
      </StudioMenu>
    </DropdownMenu>
  );
}

export function DisplayControls({ views }: { views: StudioViews }) {
  if (!views.canSplit) return null;
  if (views.left) {
    return (
      <div className="ml-auto flex shrink-0 items-center pl-1">
        <IconButton label="Agrandir la vue de droite" className="rounded-lg hover:text-foreground"
          onClick={() => views.maximize(views.main)}>
          <Maximize className="size-3.5" />
        </IconButton>
        <IconButton label="Quitter la vue partagée" title="Garder la vue de droite" aria-pressed
          className="rounded-lg aria-pressed:bg-foreground/10 aria-pressed:text-foreground"
          onClick={() => views.single(views.main)}>
          <PanelRight />
        </IconButton>
      </div>
    );
  }
  const label = views.maximized ? "Quitter la vue complète" : "Scinder la vue";
  return (
    <div className="flex shrink-0 items-center rounded-full bg-foreground/[0.07]">
      <Button variant="ghost" title={label} aria-label={label}
        className="h-8 gap-1.5 rounded-l-full rounded-r-none pr-1 pl-3 text-[13px] font-normal"
        onClick={views.split}>
        {views.maximized ? <Minimize className="size-3.5" /> : <PanelRight className="size-3.5" />}
        <span className="@max-[855px]/studio:hidden">{label}</span>
      </Button>
      <SplitMenu views={views} />
    </div>
  );
}
