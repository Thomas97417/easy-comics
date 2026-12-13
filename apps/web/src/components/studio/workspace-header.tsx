import { BotMessageSquare, FileText, Layers3, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ComicPage } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { Review } from "./agent/review";
import type { ProposalReview } from "./agent/types";
import { ImageAdjustmentControls } from "./image-adjustment-controls";
import { PageMarginField } from "./page-margin-field";
import { IconButton } from "./studio-controls";
import type { ImageAdjustment } from "./use-image-placement";
import type { StudioPanel } from "./workspace";

type Props = {
  agent: boolean;
  showProperties: () => void;
  editor: ComicEditor;
  page: ComicPage;
  review?: ProposalReview;
  panel: StudioPanel | null;
  togglePanel: (panel: StudioPanel) => void;
  editableImage?: ImageAdjustment["layer"];
  imageAdjustment?: ImageAdjustment;
  onEditImage: (id: string | null) => void;
};

export function WorkspaceHeader({
  agent, showProperties, editor, page, review, panel, togglePanel, editableImage, imageAdjustment, onEditImage,
}: Props) {
  const original = editor.page;
  const pagesButton = (
    <IconButton label="Pages et calques" aria-controls="studio-layers" aria-expanded={panel === "layers"} className="lg:hidden" onClick={() => togglePanel("layers")}>
      <Layers3 aria-hidden="true" />
    </IconButton>
  );
  const propertiesButton = (
    <IconButton label={agent ? "Agents IA" : "Propriétés"} aria-controls="studio-properties" aria-expanded={panel === "properties"} className="lg:hidden" onClick={() => togglePanel("properties")}>
      {agent ? <BotMessageSquare aria-hidden="true" /> : <SlidersHorizontal aria-hidden="true" />}
    </IconButton>
  );

  return (
    <div className="relative min-w-0">
      <div
        inert={!!review}
        className={cn(
          "flex min-h-12 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-2 sm:min-h-[49px] sm:px-6",
          review && "invisible",
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {pagesButton}
          <Button
            variant="ghost"
            className="min-w-0 shrink cursor-pointer gap-2 rounded-lg text-muted-foreground hover:bg-background hover:text-foreground"
            onClick={() => {
              editor.selectLayer(null);
              showProperties();
              if (!window.matchMedia("(min-width: 1024px)").matches && panel !== "properties")
                togglePanel("properties");
            }}
          >
            <FileText className="size-3.5" /> <span className="truncate">{original.name}</span>
          </Button>
        </div>
        {editableImage && (
          <ImageAdjustmentControls
            key={editableImage.id}
            layer={editableImage}
            adjusting={!!imageAdjustment}
            placement={imageAdjustment?.placement}
            onToggle={() => onEditImage(imageAdjustment ? null : editableImage.id)}
            onChange={(patch) => editor.updateLayer(editableImage.id, patch)}
          />
        )}
        <div className="order-last flex w-full shrink-0 items-center justify-end gap-1 min-[520px]:order-none min-[520px]:w-auto">
          {!imageAdjustment && (
            <span className="inline-flex h-8 w-32 items-center justify-center rounded-[7px] border bg-background/80 px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground tabular-nums">
              {original.width} × {original.height} px
            </span>
          )}
          <PageMarginField key={original.id} page={original} inline onChange={(margin) => editor.updatePage({ margin })} />
        </div>
        {propertiesButton}
      </div>
      {/* Keep the editing header in flow so showing a proposal preserves the canvas viewport. */}
      {review && <Review review={review} page={page} before={pagesButton} after={propertiesButton} />}
    </div>
  );
}
