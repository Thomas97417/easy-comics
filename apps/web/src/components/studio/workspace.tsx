import { useLayoutEffect, useRef, useState } from "react";
import { FileText, Layers3, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { clamp } from "@/lib/comic/geometry";
import { cn } from "@/lib/utils";
import { ComicCanvas } from "./comic-canvas";
import type { CanvasTool } from "./comic-canvas";
import { ImageAdjustmentControls } from "./image-adjustment-controls";
import { IconButton } from "./studio-controls";
import { StudioToolbar } from "./studio-toolbar";
import type { ImageAdjustment } from "./use-image-placement";

export type StudioPanel = "layers" | "properties";

type Props = {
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
      className="studio-workspace grid min-h-0 min-w-0 grid-cols-1 grid-rows-[48px_minmax(0,1fr)_62px] sm:grid-rows-[49px_minmax(0,1fr)_68px]"
    >
      <div className="flex min-w-0 items-center justify-between gap-2 px-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-1">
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
            className="min-w-0 cursor-pointer gap-2 rounded-lg text-muted-foreground hover:bg-background hover:text-foreground"
            onClick={() => {
              editor.selectLayer(null);
              if (!window.matchMedia("(min-width: 1024px)").matches && panel !== "properties")
                togglePanel("properties");
            }}
          >
            <FileText className="size-3.5" /> <span className="truncate">{page.name}</span>
          </Button>
        </div>
        <div className="flex shrink-0 items-center gap-1">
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
          {!imageAdjustment && (
            <span
              className={cn(
                "inline-flex h-8 w-32 items-center justify-center rounded-[7px] border bg-background/80 px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground tabular-nums",
                editableImage && "hidden min-[480px]:inline-flex",
              )}
            >
              {page.width} × {page.height} px
            </span>
          )}
          <IconButton
            label="Propriétés"
            aria-controls="studio-properties"
            aria-expanded={panel === "properties"}
            className="lg:hidden"
            onClick={() => togglePanel("properties")}
          >
            <SlidersHorizontal />
          </IconButton>
        </div>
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
