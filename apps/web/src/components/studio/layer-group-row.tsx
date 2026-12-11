import { ChevronRight, Ellipsis, Folder, FolderOpen, IndentDecrease, Ungroup } from "lucide-react";
import type { MouseEvent } from "react";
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
import { LayerLockButton } from "./layer-lock-button";
import { SortableRow } from "./sortable-list";
import type { SortableRowPlacement } from "./sortable-list";
import { IconButton, MoveMenuItems, StudioMenu } from "./studio-controls";

type Props = {
  group: LayerGroup;
  editor: ComicEditor;
  index: number;
  count: number;
  ancestors: LayerGroup[];
  placement: SortableRowPlacement;
  dropInside: boolean;
  expanded: boolean;
  onToggle: () => void;
  onSelect: (event: MouseEvent<HTMLButtonElement>) => void;
};

export function LayerGroupRow({
  group,
  editor,
  index,
  count,
  ancestors,
  placement,
  dropInside,
  expanded,
  onToggle,
  onSelect,
}: Props) {
  const selected = editor.selectedEntryIds.has(group.id);
  const movable = canMoveLocation({ entry: group, ancestors });
  const inherited = ancestors.some((ancestor) => ancestor.locked);
  const FolderIcon = expanded ? FolderOpen : Folder;

  return (
    <SortableRow
      id={group.id}
      name={group.name}
      disabled={!movable}
      {...placement}
      className={cn(
        "gap-x-px rounded-lg bg-muted/50 pr-1.5",
        selected && "bg-accent/60",
        dropInside && "bg-accent ring-1 ring-inset ring-primary",
      )}
    >
      <IconButton
        label={`${expanded ? "Replier" : "Déplier"} · ${group.name}`}
        className="group size-6"
        aria-expanded={expanded}
        data-no-drag
        onClick={onToggle}
      >
        <ChevronRight className="size-3.5 transition-transform group-aria-expanded:rotate-90 motion-reduce:transition-none" />
      </IconButton>
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={cn(
          "flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-lg pr-1 text-left text-xs font-semibold focus-visible:outline-2 focus-visible:outline-ring",
          selected && "text-primary",
        )}
      >
        <FolderIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
        <span className="truncate" title={group.name}>
          {group.name}
        </span>
      </button>
      <LayerLockButton
        name={group.name}
        locked={group.locked || inherited}
        inherited={inherited}
        onToggle={() => editor.setEntriesLocked(new Set([group.id]), !group.locked)}
      />
      <DropdownMenu>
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
            onMove={(step) => editor.moveLayer(group.id, step === -1 ? 1 : -1)}
          />
          {ancestors.length > 0 && (
            <DropdownMenuItem disabled={!movable} onClick={() => editor.moveLayerOut(group.id)}>
              <IndentDecrease /> Sortir du groupe
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!movable} onClick={() => editor.ungroup(group.id)}>
            <Ungroup /> Dissocier le groupe
          </DropdownMenuItem>
        </StudioMenu>
      </DropdownMenu>
    </SortableRow>
  );
}
