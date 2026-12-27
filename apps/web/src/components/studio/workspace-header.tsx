import {
  BookOpen, BotMessageSquare, Eye, FileText, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Smartphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ComicPage } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { Review } from "./agent/review";
import { PageOverview } from "./book/page-overview";
import type { ProposalReview } from "./agent/types";
import { ImageAdjustmentControls } from "./image-adjustment-controls";
import { PanelBreadcrumbs } from "./panel-selection/breadcrumbs";
import { PageMarginField } from "./page-margin-field";
import { PageSettingsMenu } from "./page-settings-menu";
import { IconButton } from "./studio-controls";
import type { ImageAdjustment } from "./use-image-placement";
import type { StudioPanels } from "./use-studio-panels";
import { useStudioIds } from "./studio-ids";

type Props = {
  openChat: () => void;
  guide: boolean;
  toggleGuide: () => void;
  panels: StudioPanels;
  selectPage: (id: string) => void;
  editor: ComicEditor;
  page: ComicPage;
  review?: ProposalReview;
  showReview?: () => void;
  editableImage?: ImageAdjustment["layer"];
  imageAdjustment?: ImageAdjustment;
  onEditImage: (id: string | null) => void;
};

export function WorkspaceHeader({
  guide, toggleGuide, openChat, panels, selectPage, editor, page, review, showReview,
  editableImage, imageAdjustment, onEditImage,
}: Props) {
  const ids = useStudioIds();
  const original = editor.page;
  const inPanel = editor.panel?.group;
  const showProperties = () => panels.show("properties");
  function showPage() {
    editor.selectLayer(null);
    showProperties();
  }
  const reviewing = review?.visible ?? false;
  const openReview = showReview ?? review?.show;
  const showImageControls = editableImage && (!inPanel || imageAdjustment || editor.layer?.id === editor.frame?.id);
  const pagesOpen = panels.layers !== "closed";
  const propertiesOpen = panels.properties !== "closed";
  const pagesLabel = editor.comic.webtoon ? "Séquences et calques" : "Pages et calques";
  const pagesButton = (
    <IconButton label={pagesLabel} aria-controls={ids.left} aria-expanded={pagesOpen}
      title={`${pagesOpen ? "Replier" : "Afficher"} les ${pagesLabel.toLowerCase()}`}
      onClick={() => panels.toggle("layers")}>
      {pagesOpen ? <PanelLeftClose /> : <PanelLeftOpen />}
    </IconButton>
  );
  const propertiesButton = (
    <IconButton label="Propriétés" aria-controls={ids.right} aria-expanded={propertiesOpen}
      title={propertiesOpen ? "Replier les propriétés" : "Afficher les propriétés"}
      onClick={() => panels.toggle("properties")}>
      {propertiesOpen ? <PanelRightClose /> : <PanelRightOpen />}
    </IconButton>
  );

  return (
    <div
      role={reviewing ? "group" : undefined}
      aria-label={reviewing ? "Aperçu de la proposition" : undefined}
      className={cn(
        "relative min-w-0",
        openReview && "flex items-center gap-0.5 px-2.5 sm:gap-1 @min-[660px]/canvas:px-5",
        reviewing && "z-10 bg-background shadow-[inset_0_-1px_var(--border)]",
      )}
    >
      <div className="@container relative min-w-0 flex-1">
        <div
          inert={reviewing}
          className={cn(
            "flex min-h-12 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-2 sm:min-h-[49px]",
            !openReview && "px-2.5 @min-[660px]:px-5",
            reviewing && "invisible opacity-0",
          )}
        >
          {pagesButton}
          <div className="@container/page-nav flex min-w-0 flex-1 items-center gap-1">
            {inPanel ? (
              <PanelBreadcrumbs editor={editor} showPage={showPage} showProperties={showProperties} />
            ) : (
              <Button variant="ghost" onClick={showPage}
                title={original.name}
                className="min-w-0 shrink cursor-pointer gap-1.5 rounded-lg px-1.5 text-muted-foreground hover:bg-background hover:text-foreground">
                <FileText className="size-3.5" /> <span className="truncate">{original.name}</span>
              </Button>
            )}
            <PageOverview editor={editor} current={page.id} onSelect={selectPage} />
          </div>
          <div className={cn(
            "order-last flex w-full shrink-0 flex-wrap items-center justify-end gap-1",
            showImageControls ? "@min-[760px]:order-none @min-[760px]:w-auto" : "@min-[540px]:order-none @min-[540px]:w-auto",
          )}>
            {showImageControls && (
              <ImageAdjustmentControls
                key={editableImage.id}
                layer={editableImage}
                adjusting={!!imageAdjustment}
                placement={imageAdjustment?.placement}
                onToggle={() => onEditImage(imageAdjustment ? null : editableImage.id)}
                onChange={(patch) => editor.updateLayer(editableImage.id, patch)}
              />
            )}
            {!editor.comic.webtoon && (
              <Button variant="ghost" aria-pressed={editor.spreadMode} aria-label="Afficher en double page"
                title="Afficher en double page" className="h-8 cursor-pointer rounded-lg px-2 text-muted-foreground aria-pressed:bg-accent aria-pressed:text-primary"
                onClick={() => editor.setSpreadMode(!editor.spreadMode)}>
                <BookOpen /> <span className="hidden @min-[704px]:inline">Double page</span>
              </Button>
            )}
            {!imageAdjustment && <PageSettingsMenu key={original.id + reviewing} editor={editor} />}
            {editor.comic.webtoon ? (
              <IconButton label="Repère d’écran mobile" aria-pressed={guide} className={guide ? "bg-accent text-primary" : ""} onClick={toggleGuide}>
                <Smartphone />
              </IconButton>
            ) : <PageMarginField key={original.id} page={original} inline onChange={(margin) => editor.updatePage({ margin })} />}
          </div>
          {!openReview && propertiesButton}
        </div>
        {/* Keep the editing header in flow so showing a proposal preserves the canvas viewport. */}
        {review?.visible && <Review review={review} page={page} before={pagesButton} />}
      </div>
      {openReview && !reviewing && (
        <IconButton label="Voir sur le canevas" onClick={openReview}>
          <Eye aria-hidden="true" />
        </IconButton>
      )}
      {reviewing && <IconButton label="Agent IA" onClick={openChat}><BotMessageSquare /></IconButton>}
      {openReview && propertiesButton}
    </div>
  );
}
