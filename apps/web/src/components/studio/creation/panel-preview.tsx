import { useId, useMemo, type ReactNode } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { Point } from "@/lib/comic/geometry";
import type { FrameLayer, LayerEntry } from "@/lib/comic/model";
import { rectangle } from "@/lib/comic/panels/geometry";
import { transformChild } from "@/lib/comic/panels/transform";
import { ComicSurface } from "../comic-surface";

export function pointList(points: Point[]) {
  return points.map((p) => `${p.x * 100},${p.y * 100}`).join(" ");
}

type Props = {
  editor: ComicEditor;
  frame: FrameLayer;
  parts: Point[][];
  children: ReactNode;
};

export function PanelPreview({ editor, frame, parts, children }: Props) {
  const clip = useId();
  const ratio = frame.width / frame.height;
  const group = editor.frame === frame ? editor.panel?.group : undefined;
  const preview = useMemo(() => {
    const base = {
      ...frame, hidden: false, polygon: undefined, x: 0, y: 0,
      rotation: 0, flipX: false, flipY: false, border: 0, radius: 0,
    };
    const local = (entry: LayerEntry): LayerEntry =>
      entry.kind === "group"
        ? { ...entry, layers: entry.layers.map(local) }
        : { ...entry, ...transformChild(entry, frame, base) };
    return {
      ...editor.page,
      width: frame.width,
      height: frame.height,
      layers: [base, ...(group?.layers.slice(1).map(local) ?? [])],
    };
  }, [editor.page, group, frame]);

  return (
    <div className="studio-workspace grid h-[min(34dvh,17rem)] place-items-center rounded-xl border p-6">
      <div
        className="relative shadow-sm"
        style={{
          width: `min(100%, calc((min(34dvh, 17rem) - 3.2rem) * ${ratio}))`,
          aspectRatio: ratio,
        }}
      >
        {/* One canvas for the whole drawing, even when many cuts intersect. */}
        <div className="absolute inset-0" style={{ clipPath: `url(#${clip})` }}>
          <ComicSurface
            page={preview}
            previewWidth={Math.max(1, Math.round(Math.min(920, 600 * ratio)))}
            className="size-full"
          />
        </div>
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          <defs>
            <clipPath id={clip} clipPathUnits="objectBoundingBox">
              {parts.map((part, i) => <polygon key={i} points={pointList(part)} transform="scale(.01)" />)}
            </clipPath>
          </defs>
          {parts.map((part, i) => (
            <polygon
              key={i}
              points={pointList(part)}
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              className="fill-brand/10 stroke-brand"
            />
          ))}
          <polygon
            points={pointList(rectangle)}
            fill="none"
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
            className="stroke-foreground/30"
          />
        </svg>
        {children}
      </div>
    </div>
  );
}
