import { ImagePlus, X } from "lucide-react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ComicPage } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import type { LayerChange } from "./agent/proposal-layers";
import type { PendingPages, ProposalReview } from "./agent/types";
import { LayerListSection } from "./layer-list-section";
import { PagesPanel } from "./pages-panel";
import { IconButton } from "./studio-controls";
import { StudioSectionSplit } from "./studio-section-split";
import type { LayerPanel } from "./use-layer-panel";
import { useStudioIds } from "./studio-ids";

type Props = {
  editor: ComicEditor;
  layerPanel: LayerPanel;
  review?: ProposalReview;
  pendingPages: PendingPages;
  page: ComicPage;
  readOnly: boolean;
  layerChanges: ReadonlyMap<string, LayerChange>;
  open: boolean;
  onClose: () => void;
  onSelectionChange: (keepOpen: boolean) => void;
  onSelectPage: (id: string) => void;
  onImport: () => void;
};

export function LayersPanel({
  editor, layerPanel, review, pendingPages, page, layerChanges, readOnly, open, onClose, onSelectionChange, onSelectPage, onImport,
}: Props) {
  const ids = useStudioIds();
  return (
    <aside
      id={ids.left}
      aria-label={editor.comic.webtoon ? "Séquences et calques" : "Pages et calques"}
      className={cn(
        "absolute inset-y-0 left-0 z-30 min-h-0 w-64 flex-col border-r bg-background shadow-lg lg:static lg:z-auto lg:flex lg:w-auto lg:shadow-none",
        open ? "flex" : "hidden",
      )}
    >
      <div className="flex shrink-0 items-center justify-between border-b px-3.5 py-1.5 lg:hidden">
        <span className="pl-1 text-[13px] font-semibold">{editor.comic.webtoon ? "Séquences et calques" : "Pages et calques"}</span>
        <IconButton label="Fermer les pages et calques" onClick={onClose}>
          <X />
        </IconButton>
      </div>
      <StudioSectionSplit pages={
        <PagesPanel
          editor={editor}
          review={review}
          pendingPages={pendingPages}
          pageId={page.id}
          onClose={onClose}
          onSelect={(id) => {
            onClose();
            onSelectPage(id);
          }}
        />
      }>
        <LayerListSection
          editor={editor}
          page={page}
          changes={layerChanges}
          readOnly={readOnly}
          layerPanel={layerPanel}
          onImport={onImport}
          onSelectionChange={onSelectionChange}
        />
      </StudioSectionSplit>
      <div className="shrink-0 border-t px-3.5 py-[clamp(0.5rem,1.75svh,0.875rem)]">
        <button
          type="button"
          className="group flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] border border-dashed border-primary/30 bg-accent/30 px-2.5 py-[clamp(0.5rem,1.5svh,0.75rem)] text-left enabled:hover:border-primary enabled:hover:bg-accent/65 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50"
          disabled={readOnly}
          onClick={onImport}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes("Files")) event.preventDefault();
          }}
          onDrop={(event) => {
            event.preventDefault();
            if (!readOnly) void editor.importImages(Array.from(event.dataTransfer.files));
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
