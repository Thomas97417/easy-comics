import { useRef, useState } from "react";
import type { DragEvent, PointerEvent, RefObject } from "react";
import { ImagePlus } from "lucide-react";
import type { ComicPage, Geometry, Layer } from "@/lib/comic/model";
import type { ImageImportTarget } from "@/hooks/use-comic-editor";
import { cn } from "@/lib/utils";
import { ComicSurface } from "./comic-surface";
import { layerPosition, Selection } from "./selection";
import { useCanvasGesture } from "./use-canvas-gesture";

export type CanvasTool = "select" | "pan";

type Props = {
  page: ComicPage;
  layer?: Layer;
  scale: number;
  tool: CanvasTool;
  keepAspect: boolean;
  viewport: RefObject<HTMLDivElement | null>;
  onSelect: (id: string | null) => void;
  onCommit: (id: string, patch: Partial<Geometry>) => void;
  onDropImages: (files: File[], target: ImageImportTarget) => void;
  onImport: (layerId?: string) => void;
};

export function ComicCanvas({
  page,
  layer,
  scale,
  tool,
  keepAspect,
  viewport,
  onSelect,
  onCommit,
  onDropImages,
  onImport,
}: Props) {
  const artboard = useRef<HTMLDivElement>(null);
  const pan = useRef<{ id: number; x: number; y: number; left: number; top: number }>(null);
  const [panning, setPanning] = useState(false);
  const [dropping, setDropping] = useState(false);
  const gesture = useCanvasGesture(artboard, scale, keepAspect, onCommit);

  const paintedPage = gesture.draft
    ? {
        ...page,
        layers: page.layers.map((item) =>
          item.id === gesture.draft?.id ? { ...item, ...gesture.draft.patch } : item,
        ),
      }
    : page;
  const selected = paintedPage.layers.find((item) => item.id === layer?.id && !item.hidden);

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
    const files = Array.from(event.dataTransfer.files);
    const rect = artboard.current?.getBoundingClientRect();
    if (!files.length || !rect) return;
    const point = { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
    const frame =
      event.target instanceof Element ? event.target.closest<HTMLElement>("[data-frame-id]") : null;
    onDropImages(files, {
      point,
      layerId: files.length === 1 ? frame?.dataset.frameId : undefined,
    });
  }

  return (
    <div
      ref={viewport}
      className={cn(
        "relative overflow-auto overscroll-contain",
        tool === "pan" && "touch-none cursor-grab",
        panning && "cursor-grabbing",
      )}
      onPointerDown={startPan}
      onPointerMove={movePan}
      onLostPointerCapture={finishPan}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        setDropping(true);
      }}
      onDragLeave={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) setDropping(false);
      }}
      onDrop={handleDrop}
    >
      <div className="grid h-max min-h-full w-max min-w-full place-items-center px-5 py-5 sm:px-8">
        <div
          ref={artboard}
          className="studio-paper relative isolate touch-none"
          style={{ width: page.width * scale, height: page.height * scale }}
          onPointerDown={(event) => {
            if (tool === "select" && event.button === 0) onSelect(null);
          }}
          onPointerMove={gesture.move}
          onPointerUp={(event) => gesture.finish(event, true)}
          onLostPointerCapture={(event) => gesture.finish(event, false)}
        >
          <ComicSurface
            page={paintedPage}
            label={`Planche ${page.name}`}
            className="block size-full"
          />
          {tool === "select" && (
            <div className="absolute inset-0 overflow-hidden">
              {page.layers
                .filter((item) => !item.hidden)
                .map((item) => (
                  <div
                    key={item.id}
                    data-frame-id={item.kind === "panel" && !item.locked ? item.id : undefined}
                    className={cn("absolute touch-none", !item.locked && "cursor-move")}
                    style={layerPosition(item, scale)}
                    onPointerDown={(event) => {
                      if (event.button !== 0) return;
                      event.stopPropagation();
                      onSelect(item.id);
                      gesture.start(event, item, { kind: "move" });
                    }}
                    onDoubleClick={
                      item.kind === "panel" && !item.locked ? () => onImport(item.id) : undefined
                    }
                  />
                ))}
            </div>
          )}
          {selected && tool === "select" && (
            <Selection
              layer={selected}
              scale={scale}
              locked={selected.locked}
              onGesture={(event, action) => gesture.start(event, selected, action)}
            />
          )}
          {!page.layers.length && tool === "select" && (
            <button
              type="button"
              className="absolute inset-0 m-auto flex h-fit w-fit max-w-[90%] flex-col items-center gap-2 rounded-xl border border-dashed bg-background/85 px-4 py-4 text-center text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary"
              onClick={() => onImport()}
            >
              <ImagePlus className="size-5 text-primary" />
              Importer des images
            </button>
          )}
          {dropping && (
            <div className="pointer-events-none absolute inset-0 z-20 rounded-[2px] bg-primary/10 ring-2 ring-primary" />
          )}
        </div>
      </div>
    </div>
  );
}
