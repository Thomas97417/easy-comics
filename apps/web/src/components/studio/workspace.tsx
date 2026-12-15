import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { clamp } from "@/lib/comic/geometry";
import { flattenLayers } from "@/lib/comic/layer-stack";
import type { ComicPage } from "@/lib/comic/model";
import type { ProposalReview } from "./agent/types";
import { ComicCanvas } from "./comic-canvas";
import type { CanvasTool } from "./comic-canvas";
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
  onImport: (layerId?: string) => void;
};

export function Workspace({
  agent,
  showProperties,
  editor,
  page,
  textDraft,
  readOnly,
  review,
  showReview,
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
  const editableImage =
    tool === "select" && layer?.kind === "image" && !layer.locked && !layer.hidden ? layer : undefined;
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 520, height: 610 });
  const [zoom, setZoom] = useState<number | null>(null);
  const fit = Math.max(
    0.03,
    Math.min(1, (size.width - 68) / page.width, (size.height - 44) / page.height),
  );
  const scale = zoom ?? fit;
  const canvasTool = readOnly ? "pan" : tool;
  const layers = useMemo(() => page === editor.page ? editor.layers : flattenLayers(page.layers), [page, editor.page, editor.layers]);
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
  }, [page.id]);

  useLayoutEffect(() => {
    const view = viewport.current;
    if (!view) return;
    view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
    view.scrollTop = (view.scrollHeight - view.clientHeight) / 2;
  }, [scale, page.id]);

  return (
    <main
      aria-label="Canevas"
      className="studio-workspace grid min-h-0 min-w-0 grid-cols-1 grid-rows-[auto_minmax(0,1fr)_62px] sm:grid-rows-[auto_minmax(0,1fr)_68px]"
    >
      <h1 className="sr-only">Atelier de création de BD</h1>
      <WorkspaceHeader
        agent={agent}
        showProperties={showProperties}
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
      <ComicCanvas
        key={page.id}
        page={page}
        textDraft={textDraft}
        layers={layers}
        protectedLayerIds={protectedLayerIds}
        selectedLayers={editor.selectedLayers}
        primaryId={layer?.id}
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
        tool={canvasTool}
        readOnly={readOnly}
        setTool={setTool}
        showMeasurements={showMeasurements}
        toggleMeasurements={toggleMeasurements}
        scale={scale}
        onZoom={(next) => setZoom(next === null ? null : clamp(next, 0.1, 2.5))}
        onImport={() => onImport()}
      />
    </main>
  );
}
