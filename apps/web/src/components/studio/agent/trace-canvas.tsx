import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { flattenLayers, selectedLayerEntries } from "@/lib/comic/layer-stack";
import { isFrame } from "@/lib/comic/panels/contents";
import { frameVertices } from "@/lib/comic/panels/picking";
import type { ComicPage } from "@/lib/comic/model";
import type { Turn } from "./types";

export type CanvasTarget = { pageId: string; layerIds: string[]; reviewId?: Turn["_id"] };
type Mark = { target: CanvasTarget; clicked: boolean };
type Navigation = {
  visit: (target: CanvasTarget) => void;
  hover: (target: CanvasTarget) => () => void;
};

export const TraceCanvas = createContext<Navigation | null>(null);
const Highlight = createContext<Mark | undefined>(undefined);

export function TraceCanvasProvider({ children, page, onVisit }: {
  children: ReactNode;
  page: ComicPage;
  onVisit: (target: CanvasTarget) => void;
}) {
  const [mark, setMark] = useState<Mark>();
  const navigation = useMemo<Navigation>(() => ({
    hover(target) {
      const current = { target, clicked: false };
      if (target.pageId === page.id) setMark(current);
      return () => setMark(old => old === current ? undefined : old);
    },
    visit(target) {
      onVisit(target);
      setMark({ target, clicked: true });
    },
  }), [page.id, onVisit]);

  useEffect(() => {
    if (!mark) return;
    if (!mark.clicked) {
      if (mark.target.pageId !== page.id) setMark(undefined);
      return;
    }
    // A hidden preview registers its new page one render after the click.
    const timer = window.setTimeout(() => setMark(old => old === mark ? undefined : old), 2200);
    return () => window.clearTimeout(timer);
  }, [mark, page.id]);

  return (
    <TraceCanvas value={navigation}>
      <Highlight value={mark}>{children}</Highlight>
    </TraceCanvas>
  );
}

// Hover is purely visual. A click also brings a zoomed or off-screen case into view.
export function TraceHighlight({ page, scale, viewport }: {
  page: ComicPage; scale: number; viewport: RefObject<HTMLDivElement | null>;
}) {
  const mark = useContext(Highlight);
  const target = mark?.target.pageId === page.id ? mark.target : undefined;
  const outline = useRef<SVGGElement>(null);
  useEffect(() => {
    const view = viewport.current;
    const content = outline.current;
    if (!mark?.clicked || !target?.layerIds.length || !view || !content) return;
    const box = content.getBoundingClientRect();
    const frame = view.getBoundingClientRect();
    if (box.top < frame.top || box.bottom > frame.bottom) view.scrollTop += box.top - frame.top + (box.height - frame.height) / 2;
    if (box.left < frame.left || box.right > frame.right) view.scrollLeft += box.left - frame.left + (box.width - frame.width) / 2;
  }, [mark, target, viewport, page, scale]);
  if (!target) return null;
  const layers = flattenLayers(selectedLayerEntries(page.layers, new Set(target.layerIds)));
  if (target.layerIds.length && !layers.length) return null;
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 z-20 size-full overflow-hidden text-brand">
      <g ref={outline} stroke="currentColor" strokeWidth="3" fill="currentColor" fillOpacity=".13"
        className="drop-shadow-[0_0_2px_white]">
        {!layers.length && <rect width="100%" height="100%" strokeWidth="8" fillOpacity=".05" />}
        {layers.map(layer => {
          if (isFrame(layer)) return <polygon key={layer.id}
            points={frameVertices(layer, scale).map(p => p.x + "," + p.y).join(" ")} />;
          const { id, x, y, width, height, rotation } = layer;
          return <rect key={id} x={x * scale} y={y * scale} width={width * scale} height={height * scale} rx="3"
            transform={`rotate(${rotation} ${(x + width / 2) * scale} ${(y + height / 2) * scale})`} />;
        })}
      </g>
    </svg>
  );
}
