import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { Announcements, CollisionDetection, UniqueIdentifier } from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { GripVertical } from "lucide-react";
import { useRef } from "react";
import type { ReactNode, SyntheticEvent } from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "./studio-controls";

type ListProps = {
  labelledBy: string;
  items: { id: string; name: string }[];
  onMove: (id: string, targetId: string) => void;
  className: string;
  children: ReactNode;
};

const screenReaderInstructions = {
  draggable:
    "Appuyez sur Espace ou Entrée pour saisir cet élément. Déplacez-le avec les flèches haut et bas, puis appuyez sur Espace ou Entrée pour le déposer. Échap annule le déplacement.",
};

export function SortableList({ labelledBy, items, onMove, className, children }: ListProps) {
  const list = useRef<HTMLUListElement>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // Let a swipe scroll the list before a long press starts dragging.
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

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
    return closestCenter(args);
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
      accessibility={{ announcements, screenReaderInstructions }}
      onDragEnd={({ active, over }) => {
        if (typeof active.id === "string" && typeof over?.id === "string" && active.id !== over.id) {
          onMove(active.id, over.id);
        }
      }}
    >
      <SortableContext
        items={items}
        strategy={verticalListSortingStrategy}
        disabled={items.length < 2}
      >
        <ul ref={list} aria-labelledby={labelledBy} className={className}>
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
  children: ReactNode;
};

function isDragTarget({ currentTarget, target }: SyntheticEvent<HTMLLIElement>) {
  return (
    target instanceof Element &&
    currentTarget.contains(target) &&
    !target.closest('[data-slot="dropdown-menu-trigger"]')
  );
}

export function SortableRow({ id, name, className, children }: RowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id });
  const sortable = !attributes["aria-disabled"];

  return (
    <li
      ref={setNodeRef}
      onMouseDown={(event) => {
        if (event.button === 0 && isDragTarget(event)) listeners?.onMouseDown?.(event);
      }}
      onTouchStart={(event) => {
        if (isDragTarget(event)) listeners?.onTouchStart?.(event);
      }}
      style={{ transform: transform ? `translateY(${transform.y}px)` : undefined, transition }}
      className={cn(
        "relative flex items-center",
        className,
        sortable &&
          "cursor-grab select-none active:cursor-grabbing [&>button:not([data-slot=dropdown-menu-trigger])]:[cursor:inherit]",
        isDragging && "z-10 bg-accent shadow-md ring-1 ring-primary/40 ring-inset hover:bg-accent",
      )}
    >
      {sortable && (
        <IconButton
          {...attributes}
          ref={setActivatorNodeRef}
          label={`Déplacer ${name}`}
          className="ml-1 size-6"
          onKeyDown={(event) => listeners?.onKeyDown?.(event)}
        >
          <GripVertical aria-hidden="true" className="size-3.5" />
        </IconButton>
      )}
      {children}
    </li>
  );
}
