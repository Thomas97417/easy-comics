import { useRef } from "react";
import { Popover, PopoverContent } from "@/components/ui/popover";
import type { Point } from "@/lib/comic/geometry";
import { PanelLayerList, type PanelMenuProps } from "./layer-list";

export type PickRequest = { frameId: string; point: Point; ids: string[] };

export function PanelPicker({ point, dismiss, ...menu }: PanelMenuProps & { point: Point; dismiss: () => void }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const narrow = window.innerWidth < 600;
  const side = narrow ? "top" : "right";
  return (
    <div onPointerDown={(event) => event.stopPropagation()}>
      <span
        ref={anchor}
        aria-hidden
        className="pointer-events-none absolute size-px"
        style={{ left: point.x, top: point.y }}
      />
      <Popover
        open
        modal
        onOpenChange={(open) => {
          if (!open) dismiss();
        }}
      >
        <PopoverContent
          anchor={anchor}
          side={side}
          align={narrow ? "center" : "start"}
          sideOffset={10}
          className="max-h-[min(60dvh,var(--available-height))] w-60 max-w-[calc(100vw-1rem)] gap-1 rounded-xl p-1.5 shadow-xl"
        >
          <PanelLayerList {...menu} />
        </PopoverContent>
      </Popover>
    </div>
  );
}
