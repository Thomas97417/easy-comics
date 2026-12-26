import { useContext, useMemo, useRef, useState } from "react";
import type { DragEvent, PointerEvent, RefObject } from "react";
import { ImagePlus } from "lucide-react";
import type { BubbleLayer, ComicPage, Layer, LayerEdit } from "@/lib/comic/model";
import type { ComicEditor, ImageImportTarget } from "@/hooks/use-comic-editor";
import { panelEdits } from "@/lib/comic/panels/transform";
import { measureSelection, smartGuideTargets } from "@/lib/comic/smart-guides";
import { cn } from "@/lib/utils";
import { GapHandle } from "./gap-handle";
import { SpreadCanvas, type CanvasSpread } from "./book/spread-canvas";
import { LayerPreview } from "./number-preview";
import { SequenceStrip, type StripProps } from "./sequence-strip";
import { CanvasArtwork } from "./canvas-artwork";
import { CanvasGuides } from "./canvas-guides";
import { TraceHighlight } from "./agent/trace-canvas";
import { CanvasLayerOverlay } from "./canvas-layer-overlay";
import { MangaOverlay } from "./bubbles/manga-overlay";
import { MangaEditorContext } from "./bubbles/use-manga-editor";
import { useCanvasGesture } from "./use-canvas-gesture";
import type { ImageAdjustment } from "./use-image-placement";
import { useDraftValue } from "@/hooks/use-draft-value";
import type { TextFieldDraft } from "./use-studio-text-draft";

export type CanvasTool = "select" | "pan";

type Props = {
  editor: ComicEditor;
  onProperties: () => void;
  page: ComicPage;
  strip?: StripProps;
  spread?: CanvasSpread;
  setGap?: (value: number) => void;
  onImportEpisode?: (files: File[]) => void;
  textDraft?: TextFieldDraft;
  bubbleToAdd?: BubbleLayer | null;
  layers: Layer[];
  protectedLayerIds: ReadonlySet<string>;
  selectedLayers: Layer[];
  primaryId?: string;
  scale: number;
  tool: CanvasTool;
  readOnly?: boolean;
  keepAspect: boolean;
  showMeasurements: boolean;
  imageAdjustment?: ImageAdjustment;
  viewport: RefObject<HTMLDivElement | null>;
  onSelect: (id: string | null, toggle?: boolean) => void;
  onEditImage: (id: string) => void;
  onCommit: (edits: LayerEdit[]) => void;
  onDropImages: (files: File[], target: ImageImportTarget) => void;
  onImport: (layerId?: string, inside?: boolean) => void;
};

export function ComicCanvas({
  editor, onProperties, page, strip, spread, setGap, onImportEpisode,
  textDraft,
  bubbleToAdd,
  layers,
  protectedLayerIds,
  selectedLayers,
  primaryId,
  scale,
  tool,
  readOnly,
  keepAspect,
  showMeasurements,
  imageAdjustment,
  viewport,
  onSelect,
  onEditImage,
  onCommit,
  onDropImages,
  onImport,
}: Props) {
  const filesInput = useRef<HTMLInputElement>(null);
  const artboard = useRef<HTMLDivElement>(null);
  const pan = useRef<{ id: number; x: number; y: number; left: number; top: number }>(null);
  const [panning, setPanning] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [dimmed, setDimmed] = useState<Set<string>>();
  const parentId = editor.frame && primaryId && editor.frame.id !== primaryId ? editor.frame.id : null;
  const targets = useMemo(() => smartGuideTargets(page, selectedLayers), [page, selectedLayers]);
  const canSelect = !readOnly && tool === "select";
  const manga = useContext(MangaEditorContext);
  const gesture = useCanvasGesture(artboard, {
    targets,
    scale,
    selection: canSelect ? selectedLayers : undefined,
    keepAspect,
    adjustingImage: !!imageAdjustment,
    editingPoints: manga?.mode === "points",
    onCommit,
  });

  const draft = readOnly ? undefined : gesture.draft;
  const preview = useContext(LayerPreview);
  const edits = readOnly ? undefined : draft?.edits ?? preview;
  const appearance = useDraftValue(textDraft?.bubble);
  const previewingBubble = !!(appearance || bubbleToAdd);
  const drawingId = manga?.mode === "draw" ? manga.layer.id : undefined;
  const paintedLayers = useMemo(() => {
    if (appearance && !edits) {
      return layers.map((item) =>
        item.kind === "bubble" && item.id === textDraft?.layerId && !item.locked
          ? { ...item, ...appearance }
          : item,
      );
    }
    if (drawingId) return layers.map(item => item.id === drawingId ? { ...item, opacity: item.opacity * 0.22 } : item);
    if (!edits) return layers;
    const patches = new Map(panelEdits(page.layers, edits).map(({ id, patch }) => [id, patch]));
    return layers.map((item) => {
      const patch = patches.get(item.id);
      return patch ? { ...item, ...patch } : item;
    });
  }, [edits, layers, page.layers, appearance, textDraft, drawingId]);
  const selectedIds = new Set(selectedLayers.map((item) => item.id));
  const selected = previewingBubble ? [] : paintedLayers.filter((item) => selectedIds.has(item.id) && !item.hidden);
  const editing = manga?.mode && selected.length === 1 && selected[0].kind === "bubble" ? selected[0] : null;
  const snapGuides = draft?.guides ?? [];
  const measurements = showMeasurements && canSelect && !imageAdjustment
    ? measureSelection(selected, targets).filter(({ axis }) =>
        !snapGuides.some((guide) => guide.kind === "spacing" && guide.axis === axis),
      )
    : [];

  function startPan(event: PointerEvent<HTMLDivElement>) {
    if (tool !== "pan" || event.button !== 0 || !event.isPrimary) return;
    const view = event.currentTarget;
    pan.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: view.scrollLeft,
      top: view.scrollTop,
    };
    view.setPointerCapture(event.pointerId);
    setPanning(true);
  }

  function movePan(event: PointerEvent<HTMLDivElement>) {
    const start = pan.current;
    if (!start || start.id !== event.pointerId) return;
    event.currentTarget.scrollLeft = start.left + start.x - event.clientX;
    event.currentTarget.scrollTop = start.top + start.y - event.clientY;
  }

  function finishPan() {
    pan.current = null;
    setPanning(false);
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    setDropping(false);
    if (readOnly) return;
    const files = Array.from(event.dataTransfer.files);
    const facing = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-facing-page]") : null;
    const rect = (facing ?? artboard.current)?.getBoundingClientRect();
    if (!files.length || !rect) return;
    if (onImportEpisode && !layers.length && (files.length > 1 || event.shiftKey)) {
      onImportEpisode(files);
      return;
    }
    const point = { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
    const frame =
      event.target instanceof Element ? event.target.closest<HTMLElement>("[data-frame-id]") : null;
    onDropImages(files, {
      point,
      pageId: facing?.dataset.facingPage,
      layerId: files.length === 1 ? frame?.dataset.frameId : undefined,
    });
  }

  const board = (
    <div
      ref={artboard}
      data-artboard=""
      data-annotation-page={page.id}
      key={page.id}
      className={cn("relative isolate", strip ? "touch-pan-y" : "studio-paper touch-none")}
      style={{ width: page.width * scale, height: page.height * scale }}
      onPointerDown={(event) => {
        if (canSelect && event.button === 0) onSelect(parentId);
      }}
      onPointerMove={gesture.move}
      onPointerUp={(event) => gesture.finish(event, true)}
      onPointerCancel={(event) => gesture.finish(event, false)}
      onLostPointerCapture={(event) => gesture.finish(event, false)}
    >
      <CanvasArtwork
        webtoon={!!strip}
        page={page}
        layers={layers}
        draftLayers={paintedLayers}
        textDraft={textDraft}
        bubbleToAdd={bubbleToAdd}
        dimmed={canSelect ? dimmed : undefined}
      />
      {canSelect && editing && (
        <MangaOverlay layer={editing} scale={scale} startGesture={gesture.start}
          commit={patch => editor.updateLayer(editing.id, patch)} />
      )}
      {canSelect && !editing && (
        <CanvasLayerOverlay
          editor={editor}
          viewport={viewport}
          onProperties={onProperties}
          dragging={!!edits}
          onDim={setDimmed}
          entries={page.layers}
          layers={layers}
          protectedLayerIds={protectedLayerIds}
          selection={selectedLayers}
          selected={selected}
          primaryId={primaryId}
          scale={scale}
          imageAdjustment={imageAdjustment}
          startGesture={gesture.start}
          onSelect={onSelect}
          onEditImage={onEditImage}
          onImport={onImport}
        />
      )}
      {setGap && canSelect && <GapHandle gap={page.gapAfter ?? 0} scale={scale} commit={setGap} />}
      <CanvasGuides guides={[...snapGuides, ...measurements]} page={page} scale={scale} />
      <TraceHighlight page={page} scale={scale} viewport={viewport} />
      {!layers.length && !bubbleToAdd && canSelect && (
        <button
          type="button"
          className="absolute inset-0 m-auto flex h-fit w-fit max-w-[90%] flex-col items-center gap-2 rounded-xl border border-dashed bg-background/85 px-4 py-4 text-center text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary"
          onClick={() => onImport()}
        >
          <ImagePlus className="size-5 text-primary" />
          Importer des images
        </button>
      )}
      {!readOnly && dropping && (
        <div className="pointer-events-none absolute inset-0 z-20 rounded-[2px] bg-primary/10 ring-2 ring-primary" />
      )}
    </div>
  );

  return (
    <div
      ref={viewport}
      data-sequence-viewport={strip ? "" : undefined}
      className={cn(
        "studio-scroll-area relative overflow-auto overscroll-contain [scrollbar-gutter:auto]!",
        "lg:border-x-[0.75rem] lg:border-transparent",
        tool === "pan" && "touch-none cursor-grab",
        panning && "cursor-grabbing",
      )}
      onPointerDown={(event) => {
        startPan(event);
        if (canSelect && parentId && event.button === 0 && event.target instanceof Element &&
          !artboard.current?.contains(event.target) && !event.target.closest("button")) onSelect(parentId);
      }}
      onPointerMove={movePan}
      onLostPointerCapture={finishPan}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        if (readOnly) {
          event.dataTransfer.dropEffect = "none";
          return;
        }
        event.dataTransfer.dropEffect = "copy";
        setDropping(true);
      }}
      onDragLeave={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) setDropping(false);
      }}
      onDrop={handleDrop}
    >
      {onImportEpisode && (
        <input hidden ref={filesInput} type="file" accept="image/*" multiple onChange={(event) => {
          onImportEpisode(Array.from(event.target.files ?? []));
          event.target.value = "";
        }} />
      )}
      <div className={cn("grid h-max min-h-full w-max min-w-full place-items-center p-5 sm:max-lg:px-8", spread && "py-10")}>
        {onImportEpisode && (
          <button type="button" className="mb-3 inline-flex items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs font-semibold hover:bg-accent"
            title="Importer des images pleine largeur, dans l’ordre des noms de fichiers" onClick={() => filesInput.current?.click()}>
            <ImagePlus className="size-4" /> Importer un chapitre
          </button>
        )}
        {strip ? (
          <div style={{ width: page.width * scale }}>
            <SequenceStrip {...strip}>{board}</SequenceStrip>
          </div>
        ) : spread ? (
          <SpreadCanvas spread={spread} active={page.id} scale={scale} selectable={canSelect}>{board}</SpreadCanvas>
        ) : board}
      </div>
    </div>
  );
}
