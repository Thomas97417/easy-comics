import { Copy, Ellipsis, Eye, EyeOff, LockKeyhole, LockKeyholeOpen, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { Layer } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { LayerThumbnail } from "./layer-thumbnail";
import { SortableRow } from "./sortable-list";
import { IconButton, MoveMenuItems, StudioMenu } from "./studio-controls";

export function LayerRow({
  item,
  editor,
  index,
  onSelect,
}: {
  item: Layer;
  editor: ComicEditor;
  index: number;
  onSelect: (id: string) => void;
}) {
  const current = editor.layer?.id === item.id;
  const EyeIcon = item.hidden ? EyeOff : Eye;
  const LockIcon = item.locked ? LockKeyholeOpen : LockKeyhole;
  return (
    <SortableRow
      id={item.id}
      name={item.name}
      className={cn(
        "group gap-px rounded-lg pr-1.5 hover:bg-muted/80",
        current && "bg-accent hover:bg-accent",
      )}
    >
      <button
        type="button"
        aria-pressed={current}
        onClick={() => onSelect(item.id)}
        className={cn(
          "flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg py-[5px] pl-1.5 text-left text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring",
          current && "text-primary",
          item.hidden && "opacity-55",
        )}
      >
        <LayerThumbnail layer={item} />
        <span className="min-w-0 flex-1 truncate">{item.name}</span>
        {item.locked && (
          <LockKeyhole
            className="size-3 shrink-0 text-muted-foreground"
            aria-label="Calque verrouillé"
          />
        )}
      </button>
      <IconButton
        label={item.hidden ? `Afficher ${item.name}` : `Masquer ${item.name}`}
        className="size-6 [&_svg:not([class*='size-'])]:size-3.5"
        onClick={() => editor.updateLayer(item.id, { hidden: !item.hidden })}
      >
        <EyeIcon />
      </IconButton>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <IconButton label={`Actions · ${item.name}`} className="size-5">
              <Ellipsis className="size-3.5" />
            </IconButton>
          }
        />
        <StudioMenu align="end">
          <DropdownMenuItem onClick={() => editor.duplicateLayer(item)}>
            <Copy /> Dupliquer le calque
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => editor.updateLayer(item.id, { locked: !item.locked })}>
            <LockIcon /> {item.locked ? "Déverrouiller" : "Verrouiller"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <MoveMenuItems
            index={index}
            count={editor.page.layers.length}
            onMove={(step) => editor.moveLayer(item.id, step === -1 ? 1 : -1)}
          />
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={item.locked}
            onClick={() => editor.removeLayer(item.id)}
          >
            <Trash2 /> Supprimer le calque
          </DropdownMenuItem>
        </StudioMenu>
      </DropdownMenu>
    </SortableRow>
  );
}
