import { useLayoutEffect, useRef, useState } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { clamp } from "@/lib/comic/geometry";
import type { ComicPage } from "@/lib/comic/model";
import type { ProposalReview } from "./agent/types";
import { ComicCanvas } from "./comic-canvas";
import type { CanvasTool } from "./comic-canvas";
import { StudioToolbar } from "./studio-toolbar";
import type { ImageAdjustment } from "./use-image-placement";
import { WorkspaceHeader } from "./workspace-header";

export type StudioPanel = "layers" | "properties";

type Props = {
  agent: boolean;
  showProperties: () => void;
  editor: ComicEditor;
  page: ComicPage;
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
  onEditImage: (id: string | null) => void;
  onImport: (layerId?: string) => void;
};

export function Workspace({
  agent,
  showProperties,
  editor,
  page,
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
  const reviewing = review?.visible ?? false;
  const canvasTool = reviewing ? "pan" : tool;

  useLayoutEffect(() => {
    const view = viewport.current;
    if (!view) return;
    const resize = () => setSize({ width: view.clientWidth, height: view.clientHeight });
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
        layers={editor.layers}
        selectedLayers={editor.selectedLayers}
        primaryId={layer?.id}
        scale={scale}
        tool={canvasTool}
        readOnly={reviewing}
        keepAspect={keepAspect}
        showMeasurements={showMeasurements}
        imageAdjustment={reviewing ? undefined : imageAdjustment}
        viewport={viewport}
        onSelect={(id, toggle) => {
          if (id && toggle) editor.selectEntry(id, true);
          else editor.selectLayer(id);
        }}
        onEditImage={onEditImage}
        onCommit={editor.updateLayers}
        onDropImages={(files, target) => void editor.importImages(files, target)}
        onImport={onImport}
      />
      <StudioToolbar
        editor={editor}
        tool={canvasTool}
        readOnly={reviewing}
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
