import { Copy, Ellipsis, Eye, EyeOff, Trash2 } from "lucide-react";
import type { MouseEvent } from "react";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { Layer, LayerGroup } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { LayerLockButton } from "./layer-lock-button";
import { LayerThumbnail } from "./layer-thumbnail";
import { SortableRow } from "./sortable-list";
import type { SortableRowPlacement } from "./sortable-list";
import { IconButton, MoveMenuItems, StudioMenu } from "./studio-controls";

export function LayerRow({
  item,
  editor,
  index,
  count,
  ancestors,
  placement,
  onSelect,
}: {
  item: Layer;
  editor: ComicEditor;
  index: number;
  count: number;
  ancestors: LayerGroup[];
  placement: SortableRowPlacement;
  onSelect: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const current = editor.selectedEntryIds.has(item.id);
  const inherited = ancestors.some((group) => group.locked);
  const locked = item.locked || inherited;
  const EyeIcon = item.hidden ? EyeOff : Eye;
  return (
    <SortableRow
      id={item.id}
      name={item.name}
      disabled={locked}
      {...placement}
      className={cn(
        "group gap-px rounded-lg pr-0.5 hover:bg-muted/80",
        current && "bg-accent hover:bg-accent",
      )}
    >
      <button
        type="button"
        aria-pressed={current}
        onClick={onSelect}
        className={cn(
          "flex h-9 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-lg pl-1 text-left text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring",
          current && "text-primary",
          item.hidden && "opacity-55",
        )}
      >
        <LayerThumbnail layer={item} className="size-5" />
        <span className="min-w-0 flex-1 truncate" title={item.name}>
          {item.name}
        </span>
      </button>
      <IconButton
        label={item.hidden ? `Afficher ${item.name}` : `Masquer ${item.name}`}
        className="size-6 [&_svg:not([class*='size-'])]:size-3.5"
        disabled={locked}
        data-no-drag
        onClick={() => editor.updateLayer(item.id, { hidden: !item.hidden })}
      >
        <EyeIcon />
      </IconButton>
      <LayerLockButton
        name={item.name}
        locked={locked}
        inherited={inherited}
        onToggle={() => editor.setEntriesLocked(new Set([item.id]), !item.locked)}
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <IconButton label={`Actions · ${item.name}`} className="size-5">
              <Ellipsis className="size-3.5" />
            </IconButton>
          }
        />
        <StudioMenu align="end">
          <DropdownMenuItem disabled={locked} onClick={() => editor.duplicateLayer(item.id)}>
            <Copy /> Dupliquer le calque
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <MoveMenuItems
            index={index}
            count={count}
            disabled={locked}
            onMove={(step) => editor.moveLayer(item.id, step === -1 ? 1 : -1)}
          />
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={locked}
            onClick={() => editor.removeLayer(item.id)}
          >
            <Trash2 /> Supprimer le calque
          </DropdownMenuItem>
        </StudioMenu>
      </DropdownMenu>
    </SortableRow>
  );
}
