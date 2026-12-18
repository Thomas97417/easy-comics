import type { ReactNode } from "react";
import { X } from "lucide-react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ComicPage } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import type { LayerChange } from "./agent/proposal-layers";
import type { PendingPages, ProposalReview } from "./agent/types";
import { AccountDropZone } from "./account/account-drop-zone";
import { LayerListSection } from "./layer-list-section";
import { PagesPanel } from "./pages-panel";
import { IconButton } from "./studio-controls";
import { StudioSectionSplit } from "./studio-section-split";
import type { LayerPanel } from "./use-layer-panel";
import { useStudioIds } from "./studio-ids";

type Props = {
  editor: ComicEditor;
  layerPanel: LayerPanel;
  account: ReactNode;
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
  editor, layerPanel, account, review, pendingPages, page, layerChanges, readOnly, open, onClose, onSelectionChange, onSelectPage, onImport,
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
      <AccountDropZone readOnly={readOnly} importImages={editor.importImages}>
        {account}
      </AccountDropZone>
    </aside>
  );
}
