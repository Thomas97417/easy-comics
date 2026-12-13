import { useLayoutEffect, useRef, useState } from "react";
import { BotMessageSquare, FileText, Layers3, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { clamp } from "@/lib/comic/geometry";
import { ComicCanvas } from "./comic-canvas";
import type { CanvasTool } from "./comic-canvas";
import { ImageAdjustmentControls } from "./image-adjustment-controls";
import { PageMarginField } from "./page-margin-field";
import { IconButton } from "./studio-controls";
import { StudioToolbar } from "./studio-toolbar";
import type { ImageAdjustment } from "./use-image-placement";

export type StudioPanel = "layers" | "properties";

type Props = {
  agent: boolean;
  showProperties: () => void;
  editor: ComicEditor;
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
  const { page, layer } = editor;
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
      <div className="flex min-h-12 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-2 sm:min-h-[49px] sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <IconButton
            label="Pages et calques"
            aria-controls="studio-layers"
            aria-expanded={panel === "layers"}
            className="lg:hidden"
            onClick={() => togglePanel("layers")}
          >
            <Layers3 />
          </IconButton>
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
            <FileText className="size-3.5" /> <span className="truncate">{page.name}</span>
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
              {page.width} × {page.height} px
            </span>
          )}
          <PageMarginField key={page.id} page={page} inline onChange={(margin) => editor.updatePage({ margin })} />
        </div>
        <IconButton
          label={agent ? "Agents IA" : "Propriétés"}
          aria-controls="studio-properties"
          aria-expanded={panel === "properties"}
          className="lg:hidden"
          onClick={() => togglePanel("properties")}
        >
          {agent ? <BotMessageSquare /> : <SlidersHorizontal />}
        </IconButton>
      </div>
      <ComicCanvas
        key={page.id}
        page={page}
        layers={editor.layers}
        selectedLayers={editor.selectedLayers}
        primaryId={layer?.id}
        scale={scale}
        tool={tool}
        keepAspect={keepAspect}
        showMeasurements={showMeasurements}
        imageAdjustment={imageAdjustment}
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
        tool={tool}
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
