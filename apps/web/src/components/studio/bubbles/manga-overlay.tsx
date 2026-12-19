import { useContext, useRef, useState, type PointerEvent } from "react";
import { toast } from "@/components/ui/toast";
import { bubbleBodyOutline } from "@/lib/comic/bubbles/body-outline";
import { bubbleContour } from "@/lib/comic/bubbles/contour";
import { bubbleLayout } from "@/lib/comic/bubbles/layout";
import { insertionIndex, mangaHandles, maxMangaPoints } from "@/lib/comic/bubbles/manga-curve";
import { drawManga } from "@/lib/comic/bubbles/manga-edit";
import { pointInLayer, type Point } from "@/lib/comic/geometry";
import type { BubbleLayer, LayerUpdate } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { layerPosition } from "../selection";
import type { useCanvasGesture } from "../use-canvas-gesture";
import { MangaEditorContext } from "./use-manga-editor";

type Props = {
  layer: BubbleLayer;
  scale: number;
  startGesture: ReturnType<typeof useCanvasGesture>["start"];
  commit: (patch: LayerUpdate) => void;
};

function localPoint(event: PointerEvent, element: Element, scale: number) {
  const box = element.getBoundingClientRect();
  return { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale };
}

export function MangaOverlay({ layer, scale, startGesture, commit }: Props) {
  const editor = useContext(MangaEditorContext);
  const board = useRef<HTMLDivElement>(null);
  if (!editor?.mode) return null;
  if (editor.mode === "draw") {
    return <Freehand layer={layer} scale={scale} commit={patch => { commit(patch); editor.choose("points"); }} />;
  }
  const { box, style, radius } = bubbleLayout(layer);
  const handles = mangaHandles(box, style.mangaPoints, style.relief);
  const path = bubbleBodyOutline(box, style, radius);
  const position = (p: Point) => ({
    left: (layer.flipX ? layer.width - p.x : p.x) * scale,
    top: (layer.flipY ? layer.height - p.y : p.y) * scale,
  });
  const outline = path.map(p => {
    const { left, top } = position(p);
    return left + "," + top;
  }).join(" ");
  function insert(event: PointerEvent) {
    if (!editor || !event.isPrimary || event.button !== 0) return;
    event.stopPropagation();
    if (handles.length >= maxMangaPoints) return toast.error("Nombre maximal de points atteint.");
    const point = pointInLayer(layer, localPoint(event, board.current!, scale));
    const hit = bubbleContour(path).nearest(point);
    const index = insertionIndex(style.mangaPoints, hit.segment);
    handles.splice(index, 0, { x: hit.x, y: hit.y });
    editor.update(handles, index);
  }
  return (
    <div ref={board} className="absolute inset-0 z-10" onPointerDown={event => {
      event.stopPropagation();
      editor.choose();
    }}>
      <div className="pointer-events-none absolute" style={layerPosition(layer, scale)}>
        <svg className="absolute inset-0 size-full overflow-visible text-primary">
          <polygon points={outline} fill="transparent"
            className="pointer-events-auto cursor-move touch-none"
            onPointerDown={event => startGesture(event, layer, { kind: "move" })}
          />
          <polygon
            data-manga-contour=""
            points={outline} fill="none" stroke="transparent" strokeWidth={16} strokeLinejoin="round"
            className="pointer-events-auto cursor-copy touch-none hover:stroke-primary/15"
            onPointerDown={insert}
          />
        </svg>
        {handles.map((p, index) => (
          <button
            type="button"
            key={index}
            aria-label={`Point du contour ${index + 1}`}
            aria-pressed={editor.index === index}
            style={position(p)}
            className={cn(
              "pointer-events-auto absolute size-2.5 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none border-[1.5px] border-primary bg-background after:absolute after:-inset-1 hover:ring-2 hover:ring-primary/25 active:cursor-grabbing aria-pressed:z-10 aria-pressed:bg-primary aria-pressed:ring-2 aria-pressed:ring-background",
              p.corner ? "rounded-[1px]" : "rounded-full",
            )}
            onPointerDown={event => {
              if (event.button !== 0 || !event.isPrimary) return;
              editor.choose("points", index);
              startGesture(event, layer, { kind: "manga-point", index });
            }}
            onClick={event => { if (!event.detail) editor.choose("points", index); }}
          />
        ))}
      </div>
    </div>
  );
}

function Freehand({ layer, scale, commit }: Omit<Props, "startGesture">) {
  const pen = useRef<{ id: number; points: Point[] }>(null);
  const [line, setLine] = useState("");
  function sample(event: PointerEvent) {
    const stroke = pen.current;
    if (!stroke || stroke.id !== event.pointerId) return;
    const p = localPoint(event, event.currentTarget, scale);
    const last = stroke.points.at(-1);
    if (last && Math.hypot(p.x - last.x, p.y - last.y) * scale < 1.5) return;
    stroke.points.push(p);
    setLine(value => value + " " + p.x * scale + "," + p.y * scale);
  }
  function clear(event: PointerEvent) {
    if (pen.current?.id !== event.pointerId) return;
    pen.current = null;
    setLine("");
  }
  return (
    <svg
      aria-label="Dessiner le contour de la bulle" className="absolute inset-0 z-10 size-full cursor-crosshair touch-none"
      onPointerDown={event => {
        event.stopPropagation();
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pen.current = { id: event.pointerId, points: [] };
        sample(event);
      }}
      onPointerMove={sample}
      onPointerCancel={clear}
      onLostPointerCapture={clear}
      onPointerUp={event => {
        if (pen.current?.id !== event.pointerId) return;
        sample(event);
        const patch = drawManga(layer, pen.current.points, scale);
        clear(event);
        if (patch) commit(patch);
        else toast.error("Reprenez le tracé", "Dessinez une forme plus large, sans croiser le trait.");
      }}
    >
      {line && <polyline points={line} fill={layer.fill} fillOpacity={0.75} strokeWidth={2}
        strokeLinejoin="round" strokeLinecap="round" className="pointer-events-none stroke-primary" />}
    </svg>
  );
}
