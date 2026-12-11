import { ChevronRight, Ellipsis, Folder, FolderOpen, Ungroup } from "lucide-react";
import { useId } from "react";
import type { MouseEvent } from "react";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { canMoveEntry } from "@/lib/comic/layer-stack";
import type { LayerEntry, LayerGroup } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { LayerLockButton } from "./layer-lock-button";
import { LayerRow } from "./layer-row";
import { SortableList, SortableRow } from "./sortable-list";
import { IconButton, MoveMenuItems, StudioMenu } from "./studio-controls";

type Props = {
  group: LayerGroup;
  editor: ComicEditor;
  index: number;
  count: number;
  expanded: boolean;
  onToggle: () => void;
  onSelect: (entry: LayerEntry, event: MouseEvent<HTMLButtonElement>) => void;
};

export function LayerGroupRow({
  group,
  editor,
  index,
  count,
  expanded,
  onToggle,
  onSelect,
}: Props) {
  const labelId = useId();
  const listId = useId();
  const members = [...group.layers].reverse();
  const selected = members.every((layer) => editor.selectedIds.has(layer.id));
  const movable = canMoveEntry(group);
  const FolderIcon = expanded ? FolderOpen : Folder;

  return (
    <SortableRow
      id={group.id}
      name={group.name}
      disabled={!movable}
      className={cn("flex-wrap gap-x-px rounded-lg bg-muted/50 pr-1.5", selected && "bg-accent/60")}
    >
      <IconButton
        label={`${expanded ? "Replier" : "Déplier"} · ${group.name}`}
        className="group size-6"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        data-no-drag
        onClick={onToggle}
      >
        <ChevronRight className="size-3.5 transition-transform group-aria-expanded:rotate-90 motion-reduce:transition-none" />
      </IconButton>
      <button
        id={labelId}
        type="button"
        aria-pressed={selected}
        onClick={(event) => onSelect(group, event)}
        className={cn(
          "flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-lg pr-1 text-left text-xs font-semibold focus-visible:outline-2 focus-visible:outline-ring",
          selected && "text-primary",
        )}
      >
        <FolderIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
        <span className="truncate" title={group.name}>{group.name}</span>
      </button>
      <LayerLockButton
        name={group.name}
        locked={group.locked}
        onToggle={() => editor.setGroupLocked(group.id, !group.locked)}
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
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!movable} onClick={() => editor.ungroup(group.id)}>
            <Ungroup /> Dissocier le groupe
          </DropdownMenuItem>
        </StudioMenu>
      </DropdownMenu>
      {expanded && (
        <SortableList
          id={listId}
          nested
          labelledBy={labelId}
          className="ml-3 min-w-0 basis-full space-y-0.5 border-l pb-1 pl-1"
          items={members}
          onMove={(id, targetId) => editor.moveLayer(id, targetId, group.id)}
        >
          {members.map((layer, rank) => (
            <LayerRow
              key={layer.id}
              item={layer}
              editor={editor}
              index={rank}
              count={members.length}
              group={group}
              onSelect={(event) => onSelect(layer, event)}
            />
          ))}
        </SortableList>
      )}
    </SortableRow>
  );
}
