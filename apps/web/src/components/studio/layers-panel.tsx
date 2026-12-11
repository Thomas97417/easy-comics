import {
  ChevronDown,
  ChevronUp,
  Copy,
  Ellipsis,
  Eye,
  EyeOff,
  ImagePlus,
  Layers3,
  LockKeyhole,
  LockKeyholeOpen,
  MessageSquare,
  Plus,
  Square,
  Trash2,
  Type,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { Layer } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { IconButton, StudioMenu } from "./studio-controls";
import { LayerThumbnail } from "./layer-thumbnail";
import { PagesPanel } from "./pages-panel";

type Props = {
  editor: ComicEditor;
  open: boolean;
  onClose: () => void;
  onSelectLayer: (id: string) => void;
  onImport: () => void;
};

function LayerRow({
  item,
  editor,
  order,
  onSelect,
}: {
  item: Layer;
  editor: ComicEditor;
  order: number;
  onSelect: (id: string) => void;
}) {
  const current = editor.layer?.id === item.id;
  const EyeIcon = item.hidden ? EyeOff : Eye;
  const LockIcon = item.locked ? LockKeyholeOpen : LockKeyhole;
  return (
    <li
      className={cn(
        "group flex items-center gap-px rounded-lg pr-1.5 hover:bg-muted/80",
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
          <DropdownMenuItem disabled={order === 0} onClick={() => editor.moveLayer(item.id, 1)}>
            <ChevronUp /> Monter d’un rang
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={order === editor.page.layers.length - 1}
            onClick={() => editor.moveLayer(item.id, -1)}
          >
            <ChevronDown /> Descendre d’un rang
          </DropdownMenuItem>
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
    </li>
  );
}

export function LayersPanel({ editor, open, onClose, onSelectLayer, onImport }: Props) {
  return (
    <aside
      id="studio-layers"
      aria-label="Pages et calques"
      className={cn(
        "absolute inset-y-0 left-0 z-30 min-h-0 w-64 flex-col border-r bg-background shadow-lg lg:static lg:z-auto lg:flex lg:w-auto lg:shadow-none",
        open ? "flex" : "hidden",
      )}
    >
      <div className="flex items-center justify-between border-b px-3.5 py-1.5 lg:hidden">
        <span className="pl-1 text-[13px] font-semibold">Pages et calques</span>
        <IconButton label="Fermer les pages et calques" onClick={onClose}>
          <X />
        </IconButton>
      </div>
      <PagesPanel
        editor={editor}
        onClose={onClose}
        onSelect={(id) => {
          editor.selectPage(id);
          onClose();
        }}
      />
      <section
        aria-labelledby="layers-title"
        className="flex min-h-0 flex-1 flex-col px-3.5 pt-3.5"
      >
        <div className="mb-2 flex items-center justify-between pl-1">
          <h2 id="layers-title" className="flex items-center gap-2 text-[13px] font-semibold">
            <Layers3 className="size-3.5 text-muted-foreground" /> Calques
          </h2>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <IconButton label="Ajouter un calque" className="size-7">
                  <Plus className="size-3.5" />
                </IconButton>
              }
            />
            <StudioMenu align="end">
              <DropdownMenuItem onClick={onImport}>
                <ImagePlus /> Image
              </DropdownMenuItem>
              <DropdownMenuItem onClick={editor.addText}>
                <Type /> Texte
              </DropdownMenuItem>
              <DropdownMenuItem onClick={editor.addBubble}>
                <MessageSquare /> Bulle
              </DropdownMenuItem>
              <DropdownMenuItem onClick={editor.addPanel}>
                <Square /> Case
              </DropdownMenuItem>
            </StudioMenu>
          </DropdownMenu>
        </div>
        {editor.page.layers.length ? (
          <ul className="min-h-0 space-y-0.5 overflow-auto pb-2">
            {[...editor.page.layers].reverse().map((item, index) => (
              <LayerRow
                key={item.id}
                editor={editor}
                item={item}
                order={index}
                onSelect={onSelectLayer}
              />
            ))}
          </ul>
        ) : (
          <p className="px-1 pt-2 text-xs leading-relaxed text-muted-foreground">
            Ajoutez une image, un texte ou une case à cette page.
          </p>
        )}
      </section>
      <div className="shrink-0 border-t p-3.5">
        <button
          type="button"
          className="group flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] border border-dashed border-primary/30 bg-accent/30 px-2.5 py-3 text-left hover:border-primary hover:bg-accent/65 focus-visible:outline-2 focus-visible:outline-ring"
          onClick={onImport}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes("Files")) event.preventDefault();
          }}
          onDrop={(event) => {
            event.preventDefault();
            void editor.importImages(Array.from(event.dataTransfer.files));
          }}
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-primary group-hover:bg-background">
            <ImagePlus className="size-4" />
          </span>
          <span>
            <span className="block text-xs font-semibold">Importer des images</span>
            <span className="mt-1 block text-[11px] text-muted-foreground">ou glisser-déposer</span>
          </span>
        </button>
      </div>
    </aside>
  );
}
