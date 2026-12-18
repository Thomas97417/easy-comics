import { BotMessageSquare, Eye, EyeOff, FileText, Smartphone, Layers3, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ComicPage } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { Review } from "./agent/review";
import type { ProposalReview } from "./agent/types";
import { ImageAdjustmentControls } from "./image-adjustment-controls";
import { PanelBreadcrumbs } from "./panel-selection/breadcrumbs";
import { PageMarginField } from "./page-margin-field";
import { IconButton } from "./studio-controls";
import type { ImageAdjustment } from "./use-image-placement";
import type { StudioPanel } from "./workspace";
import { useStudioIds } from "./studio-ids";

type Props = {
  agent: boolean;
  guide: boolean;
  toggleGuide: () => void;
  showProperties: () => void;
  editor: ComicEditor;
  page: ComicPage;
  review?: ProposalReview;
  showReview?: () => void;
  panel: StudioPanel | null;
  togglePanel: (panel: StudioPanel) => void;
  editableImage?: ImageAdjustment["layer"];
  imageAdjustment?: ImageAdjustment;
  onEditImage: (id: string | null) => void;
};

export function WorkspaceHeader({
  guide, toggleGuide, agent, showProperties, editor, page, review, showReview, panel, togglePanel, editableImage, imageAdjustment, onEditImage,
}: Props) {
  const ids = useStudioIds();
  const original = editor.page;
  const inPanel = editor.panel?.group;
  function showPage() {
    editor.selectLayer(null);
    showProperties();
  }
  const reviewing = review?.visible ?? false;
  const toggleReview = review?.visible ? review.hide : showReview ?? review?.show;
  const ReviewIcon = reviewing ? EyeOff : Eye;
  const pagesButton = (
    <IconButton label={editor.comic.webtoon ? "Séquences et calques" : "Pages et calques"} aria-controls={ids.left} aria-expanded={panel === "layers"} className="lg:hidden" onClick={() => togglePanel("layers")}>
      <Layers3 aria-hidden="true" />
    </IconButton>
  );
  const propertiesButton = (
    <IconButton label={agent ? "Agents IA" : "Propriétés"} aria-controls={ids.right} aria-expanded={panel === "properties"} className="lg:hidden" onClick={() => togglePanel("properties")}>
      {agent ? <BotMessageSquare aria-hidden="true" /> : <SlidersHorizontal aria-hidden="true" />}
    </IconButton>
  );

  return (
    <div
      role={reviewing ? "group" : undefined}
      aria-label={reviewing ? "Aperçu de la proposition" : undefined}
      className={cn(
        "relative min-w-0",
        toggleReview && "flex items-center gap-0.5 px-2.5 sm:gap-1 sm:px-6",
        reviewing && "z-10 bg-background shadow-[inset_0_-1px_var(--border)]",
      )}
    >
      <div className="@container relative min-w-0 flex-1">
        <div
          inert={reviewing}
          className={cn(
            "flex min-h-12 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-2 sm:min-h-[49px]",
            !toggleReview && "px-2.5 sm:px-6",
            reviewing && "invisible opacity-0",
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1">
            {pagesButton}
            {inPanel ? (
              <PanelBreadcrumbs editor={editor} showPage={showPage} showProperties={showProperties} />
            ) : (
              <Button variant="ghost" onClick={showPage}
                className="min-w-0 shrink cursor-pointer gap-2 rounded-lg text-muted-foreground hover:bg-background hover:text-foreground">
                <FileText className="size-3.5" /> <span className="truncate">{original.name}</span>
              </Button>
            )}
          </div>
          {editableImage && (!inPanel || imageAdjustment || editor.layer?.id === editor.frame?.id) && (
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
              <span className={cn("inline-flex h-8 w-32 items-center justify-center rounded-[7px] border bg-background/80 px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground tabular-nums",
                inPanel && "min-[520px]:@max-[665px]:hidden")}>
                {original.width} × {original.height} px
              </span>
            )}
            {editor.comic.webtoon ? (
              <IconButton label="Repère d’écran mobile" aria-pressed={guide} className={guide ? "bg-accent text-primary" : ""} onClick={toggleGuide}>
                <Smartphone />
              </IconButton>
            ) : <PageMarginField key={original.id} page={original} inline onChange={(margin) => editor.updatePage({ margin })} />}
          </div>
          {!toggleReview && propertiesButton}
        </div>
        {/* Keep the editing header in flow so showing a proposal preserves the canvas viewport. */}
        {review?.visible && <Review review={review} page={page} before={pagesButton} />}
      </div>
      {toggleReview && (
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <IconButton
            label={reviewing ? "Masquer les modifications" : "Voir sur le canevas"}
            aria-expanded={reviewing}
            onClick={toggleReview}
          >
            <ReviewIcon aria-hidden="true" />
          </IconButton>
          {propertiesButton}
        </div>
      )}
    </div>
  );
}
