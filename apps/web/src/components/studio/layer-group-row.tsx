import { ChevronRight, Ellipsis, Folder, FolderOpen, IndentDecrease, Ungroup } from "lucide-react";
import { memo } from "react";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { canMoveLocation } from "@/lib/comic/layer-stack";
import type { LayerGroup } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import type { LayerChange } from "./agent/proposal-layers";
import { LayerLabel } from "./layer-label";
import { SortableRow } from "./sortable-list";
import { IconButton, MoveMenuItems, StudioMenu } from "./studio-controls";

type Props = Pick<ComicEditor, "moveLayer" | "moveLayerOut" | "ungroup"> & {
  group: LayerGroup;
  selected: boolean;
  index: number;
  count: number;
  ancestors: LayerGroup[];
  indent: number;
  readOnly: boolean;
  change?: LayerChange;
  dropInside: boolean;
  expanded: boolean;
  onToggle: (id: string) => void;
  onSelect: (id: string, toggle: boolean) => void;
};

export const LayerGroupRow = memo(function LayerGroupRow({
  group,
  selected,
  moveLayer,
  moveLayerOut,
  ungroup,
  index,
  count,
  ancestors,
  indent,
  readOnly,
  change,
  dropInside,
  expanded,
  onToggle,
  onSelect,
}: Props) {
  const current = !readOnly && selected;
  const movable = !readOnly && canMoveLocation({ entry: group, ancestors });
  const FolderIcon = expanded ? FolderOpen : Folder;

  return (
    <SortableRow
      id={group.id}
      name={group.name}
      disabled={!movable}
      indent={indent}
      className={cn(
        "gap-x-px rounded-lg bg-muted/50 pr-1.5",
        change && "bg-brand/5 ring-1 ring-brand/40 ring-inset",
        current && "bg-accent/60",
        dropInside && "bg-accent ring-1 ring-inset ring-primary",
      )}
    >
      <IconButton
        label={`${expanded ? "Replier" : "Déplier"} · ${group.name}`}
        className="group size-6"
        aria-expanded={expanded}
        data-no-drag
        onClick={() => onToggle(group.id)}
      >
        <ChevronRight className="size-3.5 transition-transform group-aria-expanded:rotate-90 motion-reduce:transition-none" />
      </IconButton>
      <button
        type="button"
        aria-pressed={current}
        disabled={readOnly}
        onClick={(event) => onSelect(group.id, event.shiftKey)}
        className={cn(
          "flex h-11 min-w-0 flex-1 items-center gap-1.5 rounded-lg pr-1 text-left text-xs font-semibold focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none",
          current && "text-primary",
        )}
      >
        <FolderIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
        <LayerLabel name={group.name} change={change} group />
      </button>
      <DropdownMenu key={readOnly ? "preview" : "edit"} disabled={readOnly}>
        <DropdownMenuTrigger
          render={
            <IconButton label={`Actions · ${group.name}`} className="size-5">
              <Ellipsis className="size-3.5" />
            </IconButton>
          }
        />
        <StudioMenu align="end">
          <MoveMenuItems
            index={index}
            count={count}
            disabled={!movable}
            onMove={(step) => moveLayer(group.id, step === -1 ? 1 : -1)}
          />
          {ancestors.length > 0 && (
            <DropdownMenuItem disabled={!movable} onClick={() => moveLayerOut(group.id)}>
              <IndentDecrease /> Sortir du groupe
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!movable} onClick={() => ungroup(group.id)}>
            <Ungroup /> Dissocier le groupe
          </DropdownMenuItem>
        </StudioMenu>
      </DropdownMenu>
    </SortableRow>
  );
});
