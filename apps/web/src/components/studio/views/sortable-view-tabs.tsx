import { DndContext, pointerWithin, rectIntersection, type CollisionDetection } from "@dnd-kit/core";
import { horizontalListSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { useId, useLayoutEffect, useRef, type ReactNode, type SyntheticEvent } from "react";
import type { StudioView } from "@/lib/comic/studio-views";
import { cn } from "@/lib/utils";
import { useListSensors } from "../sortable-list";
import type { StudioViews } from "./use-studio-views";
import { viewInfo } from "./view-menu";

type Props = {
  views: StudioViews;
  compactChat: boolean;
  children: (id: StudioView, description?: string) => ReactNode;
};

// Entre deux onglets, conserver la cible que recouvre l’onglet déplacé.
const tabCollision: CollisionDetection = args => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

export function SortableViewTabs({ views, compactChat, children }: Props) {
  const id = useId();
  const sensors = useListSensors();
  const items = views.tabs.filter(tab => tab !== views.left);

  return (
    <DndContext id={id} sensors={sensors} autoScroll={false} collisionDetection={tabCollision}
      accessibility={{
        screenReaderInstructions: { draggable: "Maj et flèche gauche ou droite pour déplacer l’onglet." },
        announcements: {
          onDragStart: ({ active }) => {
            const tab = items.find(item => item === active.id);
            return tab && `Déplacement de l’onglet ${viewInfo[tab].label}.`;
          },
          onDragOver: ({ over }) => over
            ? `Position ${items.findIndex(item => item === over.id) + 1} sur ${items.length}.`
            : "Hors des onglets.",
          onDragEnd: ({ over }) => over ? "Onglet déposé." : "Déplacement annulé.",
          onDragCancel: () => "Déplacement annulé.",
        },
      }}
      onDragEnd={({ active, over }) => {
        const source = items.find(item => item === active.id);
        const target = items.find(item => item === over?.id);
        if (source && target && source !== target) views.reorder(source, target);
      }}
    >
      <SortableContext items={items} strategy={horizontalListSortingStrategy} disabled={items.length < 2}>
        {items.map(tab => (
          <SortableViewTab key={tab} id={tab} views={views} compactChat={compactChat}>{children}</SortableViewTab>
        ))}
      </SortableContext>
    </DndContext>
  );
}

function isDragTarget({ currentTarget, target }: SyntheticEvent<HTMLDivElement>) {
  return target instanceof Element && currentTarget.contains(target) && !target.closest("[data-no-drag]");
}

function SortableViewTab({ id, views, compactChat, children }: Props & { id: StudioView }) {
  const { attributes, listeners, setNodeRef, isDragging, transform, transition, items, index } = useSortable({ id });
  const sortable = !attributes["aria-disabled"];
  const focus = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    focus.current?.focus({ preventScroll: true });
    focus.current = null;
  }, [views.tabs]);

  return (
    <div ref={setNodeRef} data-sortable-view={id} data-dragging={isDragging || undefined}
      style={{ transform: transform ? `translateX(${transform.x}px)` : undefined, transition }}
      className={cn(
        "group/view relative flex min-w-0 flex-1 items-center gap-1 rounded-lg",
        id === "chat" && !views.left && "[&+div>div]:before:hidden",
        id === "chat" ? (compactChat ? "max-w-fit" : "max-w-72") : "max-w-52",
        views.showing(id) ? "@max-[575px]/strip:flex-[1.25]" : "@max-[455px]/strip:flex-none",
        sortable && "select-none [&_button:not([data-no-drag])]:cursor-grab [&_button:not([data-no-drag])]:active:cursor-grabbing",
        isDragging && "z-10 bg-card shadow-md ring-1 ring-brand/40",
      )}
      onMouseDown={event => {
        if (event.button === 0 && !event.ctrlKey && isDragTarget(event)) listeners?.onMouseDown?.(event);
      }}
      onTouchStart={event => {
        if (isDragTarget(event)) listeners?.onTouchStart?.(event);
      }}
      onKeyDown={event => {
        if (!sortable || !event.shiftKey || event.ctrlKey || event.metaKey || event.altKey ||
          (event.key !== "ArrowLeft" && event.key !== "ArrowRight") ||
          !(event.target instanceof HTMLElement && event.target.hasAttribute("data-view-tab"))) return;
        event.preventDefault();
        event.stopPropagation();
        const step = event.key === "ArrowLeft" ? -1 : 1;
        if (items[index + step] === undefined) return;
        focus.current = event.target;
        views.reorder(id, step);
      }}
    >
      {children(id, sortable ? attributes["aria-describedby"] : undefined)}
    </div>
  );
}
