import { CopyPlus, Ellipsis, Eye, EyeOff, Trash2 } from "lucide-react";
import { memo } from "react";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { Layer } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import type { LayerChange } from "./agent/proposal-layers";
import { LayerLabel } from "./layer-label";
import { LayerThumbnail } from "./layer-thumbnail";
import { SortableRow } from "./sortable-list";
import { IconButton, MoveMenuItems, StudioMenu } from "./studio-controls";

export const LayerRow = memo(function LayerRow({
  item,
  selected,
  updateLayer,
  duplicateLayer,
  moveLayer,
  removeLayer,
  index,
  count,
  listSize,
  inheritedLock,
  indent,
  readOnly,
  change,
  onSelect,
}: {
  item: Layer;
  selected: boolean;
  index: number;
  count: number;
  listSize: number;
  inheritedLock: boolean;
  indent: number;
  readOnly: boolean;
  change?: LayerChange;
  onSelect: (id: string, toggle: boolean) => void;
} & Pick<ComicEditor, "updateLayer" | "duplicateLayer" | "moveLayer" | "removeLayer">) {
  const current = !readOnly && selected;
  const locked = readOnly || item.locked || inheritedLock;
  const EyeIcon = item.hidden ? EyeOff : Eye;
  return (
    <SortableRow
      id={item.id}
      name={item.name}
      listSize={listSize}
      disabled={locked}
      indent={indent}
      className={cn(
        "group gap-px rounded-lg pr-0.5 hover:bg-muted/80",
        change && "bg-brand/5 ring-1 ring-brand/40 ring-inset",
        current && "bg-accent hover:bg-accent",
      )}
    >
      <button
        type="button"
        aria-pressed={current}
        disabled={readOnly}
        onClick={(event) => onSelect(item.id, event.shiftKey)}
        className={cn(
          "flex h-9 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-lg pl-1 text-left text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none",
          current && "text-primary",
          item.hidden && "opacity-55",
        )}
      >
        <LayerThumbnail layer={item} className="size-5" />
        <LayerLabel name={item.name} change={change} />
      </button>
      <IconButton
        label={item.hidden ? `Afficher ${item.name}` : `Masquer ${item.name}`}
        className="size-6 [&_svg:not([class*='size-'])]:size-3.5"
        disabled={locked}
        data-no-drag
        onClick={() => updateLayer(item.id, { hidden: !item.hidden })}
      >
        <EyeIcon />
      </IconButton>
      <DropdownMenu key={readOnly ? "preview" : "edit"} disabled={readOnly}>
        <DropdownMenuTrigger
          render={
            <IconButton label={`Actions · ${item.name}`} className="size-5">
              <Ellipsis className="size-3.5" />
            </IconButton>
          }
        />
        <StudioMenu align="end">
          <DropdownMenuItem disabled={locked} onClick={() => duplicateLayer(item.id)}>
            <CopyPlus /> Dupliquer le calque
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <MoveMenuItems
            index={index}
            count={count}
            disabled={locked}
            onMove={(step) => moveLayer(item.id, step === -1 ? 1 : -1)}
          />
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={locked}
            onClick={() => removeLayer(item.id)}
          >
            <Trash2 /> Supprimer le calque
          </DropdownMenuItem>
        </StudioMenu>
      </DropdownMenu>
    </SortableRow>
  );
});
