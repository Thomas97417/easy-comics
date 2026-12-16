import { useSortable } from "@dnd-kit/sortable";
import { PanelsTopLeft, Smartphone, TriangleAlert, X } from "lucide-react";
import { TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { IconButton } from "../studio-controls";
import type { ProjectTab } from "./project-tab";

type Props = {
  tab: ProjectTab;
  title: string;
  current: boolean;
  onClose: (fromKeyboard: boolean) => void;
  onStep: (step: -1 | 1) => void;
};

export function SortableProjectTab({ tab, title, current, onClose, onStep }: Props) {
  const { attributes, listeners, setNodeRef, isDragging, transform, transition } = useSortable({ id: tab.id });
  const sortable = !attributes["aria-disabled"];
  const { info } = tab;
  const Icon = info?.webtoon ? Smartphone : PanelsTopLeft;

  return (
    <div
      ref={setNodeRef}
      data-dragging={isDragging || undefined}
      style={{ transform: transform ? `translateX(${transform.x}px)` : undefined, transition }}
      className={cn(
        "relative flex h-full shrink-0 items-center border-r",
        current ? "bg-background before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-brand" : "hover:bg-background/60",
        isDragging && "z-10 bg-background shadow-md ring-1 ring-brand/40 ring-inset hover:bg-background",
      )}
    >
      <TabsTrigger
        value={tab.id} title={title}
        aria-describedby={sortable ? attributes["aria-describedby"] : undefined}
        aria-keyshortcuts={sortable ? "Shift+ArrowLeft Shift+ArrowRight" : undefined}
        className={cn(
          "h-full max-w-[min(12rem,46vw)] flex-none justify-start gap-2 border-0 bg-transparent px-3 text-muted-foreground focus-visible:-outline-offset-2 sm:max-w-60 sm:px-4",
          "data-active:bg-transparent data-active:font-semibold dark:data-active:bg-transparent",
          sortable && "cursor-grab pr-9 select-none active:cursor-grabbing sm:pr-9",
        )}
        onMouseDown={(event) => {
          if (!sortable || event.button !== 0 || event.ctrlKey) return;
          listeners?.onMouseDown?.(event);
          // Avec activateOnFocus, attendre le clic pour ne pas ouvrir un projet qu’on déplace.
          event.preventDefault();
        }}
        onClick={(event) => {
          if (event.currentTarget !== document.activeElement) {
            event.preventBaseUIHandler();
            event.currentTarget.focus();
          }
        }}
        onTouchStart={(event) => listeners?.onTouchStart?.(event)}
        onKeyDown={(event) => {
          if (!sortable) return;
          if (event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey &&
            (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
            event.preventDefault();
            event.stopPropagation();
            onStep(event.key === "ArrowLeft" ? -1 : 1);
          } else if (event.key === "Delete" && !event.repeat) {
            event.preventDefault();
            onClose(true);
          }
        }}
      >
        <Icon aria-hidden="true" className={cn("size-3.5", current && "text-primary")} />
        <span className="truncate">{title}</span>
        {info?.saveStatus === "failed" ? (
          <TriangleAlert className="size-3.5 text-destructive" aria-label="Sauvegarde indisponible" />
        ) : info?.modified && (
          <span className="size-1.5 shrink-0 rounded-full bg-primary" title="Modifications locales" />
        )}
      </TabsTrigger>
      {sortable && (
        <IconButton
          label={`Fermer ${title}`} tabIndex={-1}
          className="absolute right-1 size-7 hover:bg-foreground/10 hover:text-foreground"
          disabled={info?.saveStatus === "saving"} onClick={() => onClose(false)}
        >
          <X className="size-3.5" />
        </IconButton>
      )}
    </div>
  );
}
