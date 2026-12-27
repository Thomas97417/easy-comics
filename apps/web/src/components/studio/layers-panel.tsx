import { X } from "lucide-react";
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
import type { PanelPosition } from "./use-studio-panels";

type Props = {
  editor: ComicEditor;
  layerPanel: LayerPanel;
  review?: ProposalReview;
  pendingPages: PendingPages;
  page: ComicPage;
  readOnly: boolean;
  layerChanges: ReadonlyMap<string, LayerChange>;
  position: PanelPosition;
  onClose: () => void;
  onSelectionChange: (keepOpen: boolean) => void;
  onSelectPage: (id: string) => void;
  onImport: () => void;
};

export function LayersPanel({
  editor, layerPanel, review, pendingPages, page, layerChanges, readOnly, position, onClose, onSelectionChange, onSelectPage, onImport,
}: Props) {
  const ids = useStudioIds();
  return (
    <aside
      id={ids.left}
      aria-label={editor.comic.webtoon ? "Séquences et calques" : "Pages et calques"}
      hidden={position === "closed"}
      className={cn(
        "min-h-0 min-w-0 flex-col border-r bg-background",
        position === "closed" ? "hidden" : "flex",
        position === "drawer" && "absolute inset-y-0 left-0 z-30 w-64 max-w-full shadow-lg",
      )}
    >
      {position === "drawer" && (
        <div className="flex shrink-0 items-center justify-between border-b px-3.5 py-1.5">
          <span className="pl-1 text-[13px] font-semibold">{editor.comic.webtoon ? "Séquences et calques" : "Pages et calques"}</span>
          <IconButton label="Fermer les pages et calques" onClick={onClose}>
            <X />
          </IconButton>
        </div>
      )}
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
    </aside>
  );
}
