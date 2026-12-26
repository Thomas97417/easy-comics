import { useSortable } from "@dnd-kit/sortable";
import { ChevronRight, Folder, FolderOpen, Smartphone, TriangleAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSidebar } from "@/components/ui/sidebar";
import { TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { IconButton } from "../studio-controls";
import { ProjectConversations } from "./project-conversations";
import type { ActiveAgent } from "./project-navigation";
import type { ProjectTab, StudioSearch } from "./project-tab";

type Props = {
  tab: ProjectTab;
  title: string;
  current: boolean;
  agent?: ActiveAgent;
  index: number;
  onOpen: (search: StudioSearch) => void;
  onClose: (fromKeyboard: boolean) => void;
  onStep: (step: -1 | 1) => void;
};

const colors = ["text-primary", "text-sky-600 dark:text-sky-400", "text-violet-500 dark:text-violet-400",
  "text-emerald-600 dark:text-emerald-400", "text-amber-600 dark:text-amber-400"];

export function SortableProjectTab({ tab, title, current, index, agent, onOpen, onClose, onStep }: Props) {
  const { attributes, listeners, setNodeRef, isDragging, transform, transition } = useSortable({ id: tab.id });
  const { setOpenMobile } = useSidebar();
  const sortable = !attributes["aria-disabled"];
  const { info } = tab;
  const [expanded, setExpanded] = useState(current || index < 4);
  const Icon = info?.webtoon ? Smartphone : expanded ? FolderOpen : Folder;
  useEffect(() => {
    if (current) setExpanded(true);
  }, [current, agent?.selected, agent?.visible]);

  return (
    <div
      ref={setNodeRef}
      data-dragging={isDragging || undefined}
      style={{ transform: transform ? `translateY(${transform.y}px)` : undefined, transition }}
      className={cn(
        "group/project relative w-full shrink-0 rounded-lg",
        isDragging && "z-10 bg-card shadow-md ring-1 ring-brand/40",
      )}
    >
      <TabsTrigger
        value={tab.id} title={title}
        aria-describedby={sortable ? attributes["aria-describedby"] : undefined}
        aria-keyshortcuts={sortable ? "Shift+ArrowUp Shift+ArrowDown" : undefined}
        className={cn(
          "h-9 w-full min-w-0 justify-start gap-2.5 rounded-lg border-0 bg-transparent pr-9 pl-2.5 text-sm text-foreground/85 dark:text-foreground/85 hover:bg-foreground/5",
          "data-active:bg-foreground/[0.08] data-active:font-medium dark:data-active:bg-foreground/[0.08]",
          agent?.visible && "data-active:bg-transparent dark:data-active:bg-transparent",
          sortable && "cursor-grab select-none active:cursor-grabbing",
        )}
        onMouseDown={event => {
          if (!sortable || event.button !== 0 || event.ctrlKey) return;
          listeners?.onMouseDown?.(event);
          // Ne pas ouvrir un projet qu’on est en train de déplacer.
          event.preventDefault();
        }}
        onClick={event => {
          if (event.currentTarget !== document.activeElement) {
            event.preventBaseUIHandler();
            event.currentTarget.focus();
          }
          if (current) agent?.showCanvas();
          setExpanded(true);
          setOpenMobile(false);
        }}
        onTouchStart={event => listeners?.onTouchStart?.(event)}
        onKeyDown={event => {
          if (!sortable) return;
          if (event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey &&
            (event.key === "ArrowUp" || event.key === "ArrowDown")) {
            event.preventDefault();
            event.stopPropagation();
            onStep(event.key === "ArrowUp" ? -1 : 1);
          } else if (event.key === "Delete" && !event.repeat) {
            event.preventDefault();
            onClose(true);
          }
        }}
      >
        <Icon aria-hidden="true" className={cn("size-4 pointer-fine:group-hover/project:opacity-0", colors[tab.openingIndex % colors.length])} />
        <span className="truncate">{title}</span>
        {info?.saveStatus === "failed" ? (
          <TriangleAlert className="size-3.5 text-destructive" aria-label="Sauvegarde indisponible" />
        ) : info?.modified && (
          <span className="size-1.5 shrink-0 rounded-full bg-primary" title="Modifications locales" />
        )}
      </TabsTrigger>
      <IconButton label={(expanded ? "Replier" : "Déplier") + " · " + title} aria-expanded={expanded}
        className="absolute top-1 left-1.5 size-7 opacity-0 pointer-fine:group-hover/project:opacity-100 focus-visible:bg-muted focus-visible:opacity-100"
        onClick={() => setExpanded(!expanded)}>
        <ChevronRight className={cn("size-3.5", expanded && "rotate-90")} />
      </IconButton>
      {sortable && (
        <IconButton label={`Fermer ${title}`} tabIndex={-1}
          className="absolute top-1 right-1 size-7 hover:bg-foreground/10 hover:text-foreground pointer-fine:opacity-0 group-hover/project:opacity-100 group-focus-within/project:opacity-100"
          disabled={info?.saveStatus === "saving"} onClick={() => onClose(false)}>
          <X className="size-3.5" />
        </IconButton>
      )}
      {expanded && <ProjectConversations draftKey={info?.draftKey} agent={agent} search={tab.search}
        onOpen={onOpen} onChoose={() => setOpenMobile(false)} />}
    </div>
  );
}
