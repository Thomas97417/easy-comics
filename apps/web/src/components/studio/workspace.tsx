import { fitPageSettings } from "@my-better-t-app/backend/page-settings";
import { useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { clamp } from "@/lib/comic/geometry";
import { flattenLayers } from "@/lib/comic/layer-stack";
import { pageSpread } from "@/lib/comic/spreads";
import { SpreadControls } from "./book/spread-controls";
import type { BubbleLayer, ComicPage } from "@/lib/comic/model";
import type { ProposalReview } from "./agent/types";
import { ComicCanvas } from "./comic-canvas";
import type { CanvasTool } from "./comic-canvas";
import { PagePreview } from "./number-preview";
import { StudioToolbar } from "./studio-toolbar";
import type { ImageAdjustment } from "./use-image-placement";
import type { TextFieldDraft } from "./use-studio-text-draft";
import { WorkspaceHeader } from "./workspace-header";

export type StudioPanel = "layers" | "properties";

type Props = {
  agent: boolean;
  showProperties: () => void;
  editor: ComicEditor;
  page: ComicPage;
  textDraft?: TextFieldDraft;
  readOnly: boolean;
  review?: ProposalReview;
  showReview?: () => void;
  selectPage: (id: string) => void;
  keepAspect: boolean;
  tool: CanvasTool;
  setTool: (tool: CanvasTool) => void;
  showMeasurements: boolean;
  toggleMeasurements: () => void;
  panel: StudioPanel | null;
  togglePanel: (panel: StudioPanel) => void;
  imageAdjustment?: ImageAdjustment;
  onSelectLayer: (id: string | null, toggle?: boolean) => void;
  onEditImage: (id: string | null) => void;
  onImport: (layerId?: string, inside?: boolean) => void;
};

export function Workspace({
  agent,
  showProperties,
  editor,
  page: original,
  textDraft,
  readOnly,
  review,
  showReview,
  selectPage,
  keepAspect,
  tool,
  setTool,
  showMeasurements,
  toggleMeasurements,
  panel,
  togglePanel,
  imageAdjustment,
  onSelectLayer,
  onEditImage,
  onImport,
}: Props) {
  const { layer } = editor;
  const preview = useContext(PagePreview);
  const page = useMemo(() => preview && original === editor.page
    ? fitPageSettings({ ...original, ...preview }) : original, [preview, original, editor.page]);
  function showInspector() {
    showProperties();
    if (!window.matchMedia("(min-width: 1024px)").matches && panel !== "properties") togglePanel("properties");
  }
  const editableImage =
    tool === "select" && layer?.kind === "image" && !layer.locked && !layer.hidden ? layer : undefined;
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 520, height: 610 });
  const [guide, setGuide] = useState(false);
  const [bubbleToAdd, setBubbleToAdd] = useState<BubbleLayer | null>(null);
  const strip = editor.comic.webtoon;
  const sequences = review?.visible ? review.sequences : undefined;
  const pages = useMemo(() => page !== original
    ? editor.comic.pages.map((item) => item === original ? page : item)
    : editor.comic.pages, [original, page, editor.comic.pages]);
  const book = editor.spreadMode && !readOnly && !review?.visible;
  const pair = book ? pageSpread({ ...editor.comic, pages }, page.id) : undefined;
  const spread = pair && { ...pair, select: selectPage };
  const viewId = pair ? JSON.stringify([pair.left.id, pair.right.id]) : page.id;
  const keepScroll = useRef(false);
  const lastView = useRef<{ pageId: string; scale: number; guide: boolean; strip: boolean | undefined }>(null);
  const singleZoom = useState<number | null>(null);
  const spreadZoom = useState<number | null>(null);
  const [zoom, setZoom] = book ? spreadZoom : singleZoom;
  const fit = Math.max(
    pair ? 0.02 : 0.03,
    Math.min(1, (size.width - 68) / (pair?.width ?? page.width), strip
      ? (guide ? Math.min(0.4, (size.height - 18) / (page.width * 19.5 / 9)) : 0.58)
      : (size.height - (pair ? 84 : 44)) / (pair?.height ?? page.height)),
  );
  const scale = strip && guide ? fit : zoom ?? fit;
  const canvasTool = readOnly ? "pan" : tool;
  const layers = useMemo(() => original === editor.page ? editor.layers : flattenLayers(original.layers), [original, editor.page, editor.layers]);
  const protectedLayerIds = useMemo(() => {
    if (layers === editor.layers) return editor.protectedLayerIds;
    const originals = new Set(editor.layers.map(({ id }) => id));
    const ids = new Set(editor.protectedLayerIds);
    for (const { id } of layers) if (!originals.has(id)) ids.add(id);
    return ids;
  }, [layers, editor.layers, editor.protectedLayerIds]);

  useLayoutEffect(() => {
    const view = viewport.current;
    if (!view) return;
    // Include the space reserved for the resize handles in the page margins.
    const resize = () => setSize({ width: view.offsetWidth, height: view.clientHeight });
    const observer = new ResizeObserver(resize);
    observer.observe(view);
    resize();
    return () => observer.disconnect();
  }, [viewId]);

  useLayoutEffect(() => {
    const view = viewport.current;
    if (!view) return;
    // Au retour dans un onglet, laisser le canevas à l’endroit où on l’a quitté.
    const last = lastView.current;
    if (last?.pageId === viewId && last.scale === scale && last.guide === guide && last.strip === strip) return;
    lastView.current = { pageId: viewId, scale, guide, strip };
    if (strip && keepScroll.current) {
      keepScroll.current = false;
      return;
    }
    view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
    const active = view.querySelector<HTMLElement>("[data-active-sequence]");
    view.scrollTop = active
      ? view.scrollTop + active.getBoundingClientRect().top - view.getBoundingClientRect().top - (guide ? 8 : 72)
      : (view.scrollHeight - view.clientHeight) / 2;
  }, [scale, viewId, strip, guide]);

  return (
    <main
      aria-label="Canevas"
      className="studio-workspace grid min-h-0 min-w-0 grid-cols-1 grid-rows-[auto_auto_minmax(0,1fr)_62px] sm:grid-rows-[auto_auto_minmax(0,1fr)_68px]"
    >
      <h1 className="sr-only">Atelier de création de BD</h1>
      <WorkspaceHeader
        guide={guide}
        toggleGuide={() => { setZoom(null); setGuide((show) => !show); }}
        agent={agent}
        showProperties={showInspector}
        editor={editor}
        page={page}
        review={review}
        showReview={showReview}
        panel={panel}
        togglePanel={togglePanel}
        editableImage={editableImage}
        imageAdjustment={imageAdjustment}
        onEditImage={onEditImage}
      />
      {book ? <SpreadControls editor={editor} spread={spread} selectPage={selectPage} /> : <div />}
      <ComicCanvas
        editor={editor}
        onProperties={showInspector}
        key={strip ? editor.draftKey : viewId}
        spread={spread}
        strip={strip ? {
          pages: sequences ?? pages, active: page.id, guide,
          select: canvasTool === "select" ? (id) => {
            keepScroll.current = true;
            selectPage(id);
          } : undefined,
        } : undefined}
        setGap={strip && !sequences && !editor.isPageProtected(page.id) ? (gapAfter) => editor.updatePage({ gapAfter }) : undefined}
        onImportEpisode={strip && !sequences ? editor.importEpisode : undefined}
        page={page}
        textDraft={textDraft}
        bubbleToAdd={readOnly ? null : bubbleToAdd}
        layers={layers}
        protectedLayerIds={protectedLayerIds}
        selectedLayers={editor.canvasLayers}
        primaryId={editor.group?.panel ? editor.frame?.id : layer?.id}
        scale={scale}
        tool={canvasTool}
        readOnly={readOnly}
        keepAspect={keepAspect}
        showMeasurements={showMeasurements}
        imageAdjustment={readOnly ? undefined : imageAdjustment}
        viewport={viewport}
        onSelect={onSelectLayer}
        onEditImage={onEditImage}
        onCommit={editor.updateLayers}
        onDropImages={(files, target) => void editor.importImages(files, target)}
        onImport={onImport}
      />
      <StudioToolbar
        editor={editor}
        viewport={viewport}
        onPreviewBubble={setBubbleToAdd}
        tool={canvasTool}
        readOnly={readOnly}
        setTool={setTool}
        showMeasurements={showMeasurements}
        toggleMeasurements={toggleMeasurements}
        scale={scale}
        onZoom={(next) => { setGuide(false); setZoom(next === null ? null : clamp(next, 0.1, 2.5)); }}
        onImport={() => onImport()}
      />
    </main>
  );
}
