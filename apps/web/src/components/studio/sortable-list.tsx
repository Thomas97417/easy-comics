import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type {
  Announcements,
  CollisionDetection,
  KeyboardCoordinateGetter,
  UniqueIdentifier,
} from "@dnd-kit/core";
import { rectSortingStrategy, sortableKeyboardCoordinates, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { GripVertical } from "lucide-react";
import { useMemo, useRef } from "react";
import type { ReactNode, SyntheticEvent } from "react";
import { useEventCallback } from "@/hooks/use-event-callback";
import { cn } from "@/lib/utils";
import { IconButton } from "./studio-controls";

type ListProps = {
  labelledBy: string;
  items: { id: string; name: string }[];
  onMove: (id: string, targetId: string) => void;
  canMove?: (id: string, targetId: string) => boolean;
  onDraggingChange?: (dragging: boolean) => void;
  className: string;
  disabled?: boolean;
  grid?: "rtl" | "ltr";
  children: ReactNode;
};

export const screenReaderInstructions = {
  draggable:
    "Appuyez sur Espace ou Entrée pour saisir cet élément. Déplacez-le avec les flèches haut et bas, puis appuyez sur Espace ou Entrée pour le déposer. Échap annule le déplacement.",
};

const mouseOptions = { activationConstraint: { distance: 5 } };
// Let a swipe scroll the list before a long press starts dragging.
const touchOptions = { activationConstraint: { delay: 180, tolerance: 6 } };

export function useListSensors(keyboardCoordinates?: KeyboardCoordinateGetter, scrollBehavior: ScrollBehavior = "smooth") {
  const coordinateGetter = useEventCallback(keyboardCoordinates ?? (() => {}));
  const keyboardOptions = useMemo(() => ({ coordinateGetter, scrollBehavior }), [coordinateGetter, scrollBehavior]);
  const keyboard = useSensor(KeyboardSensor, keyboardOptions);
  return useSensors(
    useSensor(MouseSensor, mouseOptions),
    useSensor(TouchSensor, touchOptions),
    keyboardCoordinates ? keyboard : null,
  );
}

export function SortableList({
  labelledBy, items, onMove, canMove, onDraggingChange, className, disabled, children, grid,
}: ListProps) {
  const list = useRef<HTMLUListElement>(null);
  const allowed = (id: UniqueIdentifier, targetId: UniqueIdentifier) =>
    id === targetId || !canMove || canMove(String(id), String(targetId));

  const keyboardCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
    if (event.code !== "ArrowUp" && event.code !== "ArrowDown") return;
    event.preventDefault();
    const { active, over, collisionRect, droppableRects } = context;
    const index = items.findIndex((item) => item.id === (over?.id ?? active?.id));
    if (index < 0 || !active) return;
    const step = event.code === "ArrowUp" ? -1 : 1;
    let position = index + step;
    while (items[position] && !allowed(active.id, items[position].id)) position += step;
    const next = items[position];
    const bounds = next && droppableRects.get(next.id);
    if (!bounds || !collisionRect) return;
    // Center the item on its neighbor even when an expanded group is taller than a row.
    return { x: collisionRect.left, y: bounds.top + (bounds.height - collisionRect.height) / 2 };
  };
  const sensors = useListSensors(grid ? sortableKeyboardCoordinates : keyboardCoordinates);

  const collisionDetection: CollisionDetection = (args) => {
    const pointer = args.pointerCoordinates;
    const bounds = list.current?.getBoundingClientRect();
    if (
      pointer &&
      bounds &&
      (pointer.x < bounds.left ||
        pointer.x > bounds.right ||
        pointer.y < bounds.top ||
        pointer.y > bounds.bottom)
    ) {
      return [];
    }
    const matches = closestCenter(args);
    const target = matches[0]?.id;
    return target != null && !allowed(args.active.id, target) ? [] : matches;
  };

  const rank = (id: UniqueIdentifier | undefined) => items.findIndex((item) => item.id === id) + 1;
  const announcements: Announcements = {
    onDragStart({ active }) {
      const item = items.find(({ id }) => id === active.id);
      return item && `Déplacement de ${item.name}.`;
    },
    onDragOver({ over }) {
      const position = rank(over?.id);
      return position ? `Rang ${position} sur ${items.length}.` : "Hors de la liste.";
    },
    onDragEnd({ over }) {
      const position = rank(over?.id);
      return position ? `Déposé au rang ${position}.` : "Déplacement annulé.";
    },
    onDragCancel: () => "Déplacement annulé.",
  };

  return (
    <DndContext
      id={`${labelledBy}-sort`}
      sensors={sensors}
      collisionDetection={collisionDetection}
      autoScroll={{ canScroll: (element) => element === list.current }}
      accessibility={{ announcements, screenReaderInstructions: grid ? {
        draggable: "Appuyez sur Espace pour saisir une page, utilisez les flèches puis Espace pour la déposer. Échap annule.",
      } : screenReaderInstructions }}
      onDragStart={() => onDraggingChange?.(true)}
      onDragCancel={() => onDraggingChange?.(false)}
      onDragEnd={({ active, over }) => {
        onDraggingChange?.(false);
        if (
          !disabled &&
          typeof active.id === "string" &&
          typeof over?.id === "string" &&
          active.id !== over.id &&
          allowed(active.id, over.id)
        ) {
          onMove(active.id, over.id);
        }
      }}
    >
      <SortableContext
        items={items}
        strategy={grid ? rectSortingStrategy : verticalListSortingStrategy}
        disabled={disabled || items.length < 2}
      >
        <ul ref={list} dir={grid} aria-labelledby={labelledBy} className={className}>
          {children}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

type RowProps = {
  id: string;
  name: string;
  className: string;
  disabled?: boolean;
  indent?: number;
  listSize?: number;
  grid?: boolean;
  children: ReactNode;
};

function isDragTarget({ currentTarget, target }: SyntheticEvent<HTMLLIElement>) {
  return (
    target instanceof Element &&
    target.closest("li") === currentTarget &&
    !target.closest('[data-slot="dropdown-menu-trigger"], [data-no-drag]')
  );
}

export function SortableRow({ id, name, className, disabled, indent, listSize, grid, children }: RowProps) {
  const {
    attributes,
    index,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: disabled ? { draggable: true } : undefined });
  const sortable = !attributes["aria-disabled"];

  return (
    <li
      ref={setNodeRef}
      data-sortable-id={id}
      aria-setsize={listSize}
      aria-posinset={listSize ? index + 1 : undefined}
      data-dragging={isDragging || undefined}
      onMouseDown={(event) => {
        if (
          event.button === 0 &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.shiftKey &&
          isDragTarget(event)
        ) {
          listeners?.onMouseDown?.(event);
        }
      }}
      onTouchStart={(event) => {
        if (isDragTarget(event)) listeners?.onTouchStart?.(event);
      }}
      style={{
        marginInlineStart: indent,
        transform: transform && grid ? `translate(${transform.x}px, ${transform.y}px)`
          : transform ? `translateY(${transform.y}px)` : undefined,
        transition,
      }}
      className={cn(
        "relative flex items-center",
        className,
        sortable &&
          "cursor-grab select-none active:cursor-grabbing [&>button:not([data-slot=dropdown-menu-trigger]):not([data-no-drag])]:[cursor:inherit]",
        isDragging && "z-10 bg-accent shadow-md ring-1 ring-primary/40 ring-inset hover:bg-accent",
      )}
    >
      {sortable ? (
        <IconButton
          {...attributes}
          ref={setActivatorNodeRef}
          label={`Déplacer ${name}`}
          className={cn("size-6", grid ? "h-5 w-full" : "ml-1")}
          onKeyDown={(event) => listeners?.onKeyDown?.(event)}
        >
          <GripVertical aria-hidden="true" className={cn("size-3.5", grid && "rotate-90")} />
        </IconButton>
      ) : (
        disabled && <span aria-hidden="true" className="ml-1 size-6 shrink-0" />
      )}
      {children}
    </li>
  );
}
