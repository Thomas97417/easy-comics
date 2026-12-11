import { ImagePlus, Layers3, MessageSquare, Plus, Square, Type, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { cn } from "@/lib/utils";
import { LayerRow } from "./layer-row";
import { PagesPanel } from "./pages-panel";
import { SortableList } from "./sortable-list";
import { IconButton, StudioMenu } from "./studio-controls";

type Props = {
  editor: ComicEditor;
  open: boolean;
  onClose: () => void;
  onSelectLayer: (id: string) => void;
  onImport: () => void;
};

export function LayersPanel({ editor, open, onClose, onSelectLayer, onImport }: Props) {
  const layers = [...editor.page.layers].reverse();

  return (
    <aside
      id="studio-layers"
      aria-label="Pages et calques"
      className={cn(
        "absolute inset-y-0 left-0 z-30 min-h-0 w-64 flex-col border-r bg-background shadow-lg lg:static lg:z-auto lg:flex lg:w-auto lg:shadow-none",
        open ? "flex" : "hidden",
      )}
    >
      <div className="flex shrink-0 items-center justify-between border-b px-3.5 py-1.5 lg:hidden">
        <span className="pl-1 text-[13px] font-semibold">Pages et calques</span>
        <IconButton label="Fermer les pages et calques" onClick={onClose}>
          <X />
        </IconButton>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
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
          className="flex min-h-[min(5.5rem,40%)] flex-1 flex-col px-3.5 pt-[clamp(0.5rem,1.75svh,0.875rem)]"
        >
          <div className="mb-2 flex shrink-0 items-center justify-between pl-1">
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
          {layers.length ? (
            <SortableList
              key={editor.page.id}
              labelledBy="layers-title"
              className="studio-scroll-area min-h-0 space-y-0.5 overflow-y-auto pb-2"
              items={layers}
              onMove={editor.moveLayer}
            >
              {layers.map((item, index) => (
                <LayerRow
                  key={item.id}
                  editor={editor}
                  item={item}
                  index={index}
                  onSelect={onSelectLayer}
                />
              ))}
            </SortableList>
          ) : (
            <p className="px-1 pt-2 text-xs leading-relaxed text-muted-foreground">
              Ajoutez une image, un texte ou une case à cette page.
            </p>
          )}
        </section>
      </div>
      <div className="shrink-0 border-t px-3.5 py-[clamp(0.5rem,1.75svh,0.875rem)]">
        <button
          type="button"
          className="group flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] border border-dashed border-primary/30 bg-accent/30 px-2.5 py-[clamp(0.5rem,1.5svh,0.75rem)] text-left hover:border-primary hover:bg-accent/65 focus-visible:outline-2 focus-visible:outline-ring"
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
