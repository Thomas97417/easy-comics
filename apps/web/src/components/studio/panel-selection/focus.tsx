import { useId } from "react";
import { LockKeyhole } from "lucide-react";
import { isFrame } from "@/lib/comic/panels/contents";
import { frameVertices } from "@/lib/comic/panels/picking";
import { rotatedBounds } from "@/lib/comic/geometry";
import type { FrameLayer, Geometry, Layer } from "@/lib/comic/model";
import { layerPosition } from "../selection";

function path(frame: FrameLayer, scale: number) {
  return (
    "M" +
    frameVertices(frame, scale)
      .map(({ x, y }) => x + " " + y)
      .join("L") +
    "Z"
  );
}

type Props = {
  parent?: FrameLayer;
  current?: Layer;
  preview?: Layer;
  groupPreview?: Geometry;
  previewClip?: string;
  scale: number;
};

export function PanelFocus({ parent, current, preview, groupPreview, previewClip, scale }: Props) {
  const maskId = useId();
  const box = current?.locked && rotatedBounds(current);
  const highlight = groupPreview ?? preview;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[9] overflow-hidden">
      {parent && (
        <svg className="absolute inset-0 size-full" fill="none">
          <mask id={maskId}>
            <rect width="100%" height="100%" fill="white" />
            <path d={path(parent, scale)} fill="black" />
          </mask>
          <rect width="100%" height="100%" fill="black" fillOpacity=".24" mask={`url(#${maskId})`} />
          <path d={path(parent, scale)} stroke="var(--brand)" strokeWidth="4" strokeDasharray="7 5" />
        </svg>
      )}
      {current && isFrame(current) && current.polygon && (
        <svg className="absolute inset-0 size-full" fill="none">
          <path d={path(current, scale)} stroke={parent ? "var(--studio-child)" : "var(--brand)"} strokeWidth="2" />
        </svg>
      )}
      {highlight && (
        <div className="absolute inset-0" style={{ clipPath: previewClip }}>
          {isFrame(preview) && preview.polygon ? (
            <svg className="absolute inset-0 size-full">
              <path
                d={path(preview, scale)}
                fill="var(--studio-child)"
                fillOpacity=".15"
                stroke="var(--studio-child)"
                strokeWidth="2"
              />
            </svg>
          ) : (
            <div
              className="absolute bg-blue-400/15 outline-2 -outline-offset-2 outline-blue-400"
              style={layerPosition(highlight, scale)}
            />
          )}
        </div>
      )}
      {box && (
        <span
          className="absolute grid size-6 place-items-center rounded-md bg-foreground text-background shadow"
          style={{ left: box.x * scale + 4, top: box.y * scale + 4 }}
        >
          <LockKeyhole className="size-3.5" />
        </span>
      )}
    </div>
  );
}
