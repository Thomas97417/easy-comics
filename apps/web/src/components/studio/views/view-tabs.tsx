import { ChevronRight, X } from "lucide-react";
import type { KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { agentCompletionMessages } from "@/lib/comic/agent/notifications";
import type { StudioView } from "@/lib/comic/studio-views";
import { cn } from "@/lib/utils";
import { ActivityIcon } from "../agent/conversations/activity";
import { ConversationPicker } from "../agent/conversations/picker";
import type { useAgentConversations } from "../agent/use-agent-conversations";
import { IconButton } from "../studio-controls";
import { SortableViewTabs } from "./sortable-view-tabs";
import type { StudioViews } from "./use-studio-views";
import { viewInfo } from "./view-menu";

export type ViewTabProps = {
  editor: ComicEditor;
  views: StudioViews;
  selection: ReturnType<typeof useAgentConversations>;
};

export function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
  if (event.shiftKey || (event.key !== "ArrowRight" && event.key !== "ArrowLeft")) return;
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-view-tab]"));
  const index = buttons.indexOf(event.target as HTMLButtonElement);
  if (index < 0) return;
  event.preventDefault();
  const step = event.key === "ArrowRight" ? 1 : -1;
  const next = buttons[(index + buttons.length + step) % buttons.length];
  next.focus();
  if (next.getAttribute("aria-pressed") !== "true") next.click();
}

function ViewTab({ id, editor, selection, views, description }: ViewTabProps & { id: StudioView; description?: string }) {
  const { label, Icon } = viewInfo[id];
  const { conversations, current, selected, draftId, select } = selection;
  const chat = id === "chat";
  const pinned = id === views.left;
  const active = views.showing(id);
  const picker = chat && active && conversations;
  const composing = draftId !== undefined && selected === draftId;
  const tabLabel = chat && current ? current.title : label;
  const title = chat && composing ? "Nouvelle conversation" : tabLabel;
  const status = chat && selection.activity;
  const message = status && (status === "working" ? "Génération en cours"
    : status === "paused" ? "Préparation en pause" : agentCompletionMessages[status]);
  const notification = status === "answered" ? "Nouveau résultat" : message;
  const hint = pinned ? "Agrandir la vue de gauche" : views.left ? "Afficher à droite · " + title : title;
  const closable = views.tabs.length > 1;
  return (
    <div className={cn(
      "group/tab relative flex h-[30px] min-w-0 flex-1 items-center rounded-lg",
      pinned && chat && !current && "mr-auto max-w-fit",
      active ? "text-foreground" : "text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground",
      active && !pinned && "bg-foreground/[0.09]",
      !active && "before:absolute before:-left-0.5 before:h-3.5 before:w-px before:bg-border group-first/view:before:hidden",
      !active && "@max-[455px]/strip:w-8 @max-[455px]/strip:flex-none @max-[455px]/strip:before:hidden",
    )}>
      <Button type="button" variant="ghost" data-view-tab={id}
        title={hint} aria-pressed={active} aria-describedby={description}
        aria-keyshortcuts={description ? "Delete Shift+ArrowLeft Shift+ArrowRight" : closable ? "Delete" : undefined}
        aria-label={notification ? label + " " + notification : label}
        onClick={() => pinned ? views.maximize(id) : views.reveal(id)}
        onAuxClick={event => { if (closable && event.button === 1) views.dismiss(id); }}
        onKeyDown={event => {
          if (event.key !== "Delete" || event.repeat || !closable) return;
          event.preventDefault();
          const group = event.currentTarget.closest("[data-studio-views]");
          views.dismiss(id);
          requestAnimationFrame(() => {
            const active = group?.querySelectorAll<HTMLElement>('[data-view-tab][aria-pressed="true"]');
            active?.[active.length - 1]?.focus({ preventScroll: true });
          });
        }}
        className={cn(
          "h-full min-w-0 flex-1 justify-start gap-2 rounded-lg border-0 px-2.5 text-[13px] font-normal hover:bg-transparent dark:hover:bg-transparent",
          !picker && "@max-[575px]/strip:gap-1.5 @max-[575px]/strip:px-1.5",
          !active && "@max-[455px]/strip:justify-center @max-[455px]/strip:px-0",
          picker && "w-6 flex-none gap-1 pr-0 pl-2",
        )}>
        <Icon aria-hidden="true" className="size-[15px]" />
        {!picker && <span className={cn("truncate", !active && "@max-[455px]/strip:hidden")}>{tabLabel}</span>}
        {status && message && (
          <span title={message} className={cn("shrink-0", picker ? "absolute top-0 left-0" :
            "@max-[455px]/strip:absolute @max-[455px]/strip:top-0.5 @max-[455px]/strip:right-0.5")}>
            <ActivityIcon activity={status} compact />
            <span className="sr-only">{notification}</span>
          </span>
        )}
      </Button>
      {picker && (
        <ConversationPicker key={editor.draftKey} editor={editor} conversations={conversations}
          current={current} select={select} composing={composing} draftLabel={label} />
      )}
      {closable && (
        <IconButton data-no-drag="" label={"Fermer l’onglet " + label} onClick={() => views.dismiss(id)}
          className={cn(
            "mr-1 size-6 rounded-md text-muted-foreground hover:bg-foreground/10 hover:text-foreground",
            !active && "opacity-0 group-hover/tab:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 @max-[575px]/strip:hidden",
            "@max-[300px]/strip:hidden",
          )}>
          <X className="size-3.5" />
        </IconButton>
      )}
    </div>
  );
}

function ChatChevron({ views }: { views: StudioViews }) {
  if (!views.canSplit) {
    if (views.tabs.at(-1) === "chat") return null;
    return (
      <ChevronRight aria-hidden="true" data-no-drag=""
        className="size-4 shrink-0 text-muted-foreground @min-[455px]/strip:mx-1.5" />
    );
  }

  const label = views.maximized ? "Restaurer la vue partagée" : "Afficher l’agent avec " + viewInfo[views.chatPartner].label;
  return (
    <Tooltip>
      <TooltipTrigger delay={250} render={
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label} onClick={views.split} data-no-drag=""
          className="cursor-pointer rounded-full text-muted-foreground hover:text-foreground">
          <ChevronRight />
        </Button>
      } />
      <TooltipContent side="bottom" showArrow={false} className="rounded-full border bg-popover text-popover-foreground shadow-sm">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

export function ViewTabs({ pinned, ...props }: ViewTabProps & { pinned?: boolean }) {
  const { left } = props.views;
  if (pinned) return left && <ViewTab id={left} {...props} />;
  return (
    <SortableViewTabs views={props.views} compactChat={!props.selection.current}>
      {(id, description) => <>
        <ViewTab id={id} description={description} {...props} />
        {id === "chat" && !left && <ChatChevron views={props.views} />}
      </>}
    </SortableViewTabs>
  );
}
