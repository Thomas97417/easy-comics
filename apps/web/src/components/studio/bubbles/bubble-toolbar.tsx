import { useEffect, useRef, type RefObject } from "react";
import { ChevronDown, MessageSquare } from "lucide-react";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { BubbleBounds } from "@/lib/comic/bubbles/layout";
import { bubblePresets, newBubble, type BubblePresetId } from "@/lib/comic/bubbles/presets";
import type { BubbleLayer, ComicPage } from "@/lib/comic/model";
import { IconButton, StudioMenu } from "../studio-controls";
import { BubblePreview } from "./bubble-preview";

type Props = {
  page: ComicPage;
  viewport: RefObject<HTMLDivElement | null>;
  onPreview: (layer: BubbleLayer | null) => void;
  onAdd: (preset?: BubblePresetId, visible?: BubbleBounds) => void;
  disabled?: boolean;
};

export function BubbleToolbar({ page, viewport, onPreview, onAdd, disabled }: Props) {
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => () => onPreview(null), [page.id, disabled, onPreview]);

  function visibleArea() {
    const view = viewport.current?.getBoundingClientRect();
    const board = viewport.current?.querySelector("[data-artboard]")?.getBoundingClientRect();
    if (!view || !board?.width) return;
    const scale = board.width / page.width;
    const left = Math.max(board.left, view.left);
    const top = Math.max(board.top, view.top);
    const right = Math.min(board.right, view.right);
    const bottom = Math.min(board.bottom, view.bottom, (menu.current?.getBoundingClientRect().top ?? Infinity) - 12);
    return {
      x: (left - board.left) / scale, y: (top - board.top) / scale,
      width: (right - left) / scale, height: (bottom - top) / scale,
    };
  }

  return (
    <div className="flex shrink-0 items-center">
      <IconButton label="Ajouter une bulle" className="size-7 @max-[375px]:size-6 @[525px]:size-8" disabled={disabled} onClick={() => onAdd()}>
        <MessageSquare />
      </IconButton>
      <DropdownMenu
        disabled={disabled}
        onOpenChange={(open) => { if (!open) onPreview(null); }}
        onItemHighlighted={(element, { reason }) => {
          if (reason !== "keyboard") return;
          const preset = bubblePresets.find(({ id }) => id === element?.dataset.preset);
          if (preset) onPreview(newBubble(page, preset.id, visibleArea()));
        }}
      >
        <DropdownMenuTrigger
          render={
            <IconButton label="Choisir un modèle de bulle" className="h-7 w-5 @[525px]:h-8">
              <ChevronDown className="size-3" />
            </IconButton>
          }
        />
        <StudioMenu ref={menu} side="top">
          {bubblePresets.map((preset) => (
            <DropdownMenuItem
              key={preset.id}
              data-preset={preset.id}
              onPointerEnter={(event) => {
                if (event.pointerType !== "touch") onPreview(newBubble(page, preset.id, visibleArea()));
              }}
              onPointerLeave={() => onPreview(null)}
              onClick={() => onAdd(preset.id, visibleArea())}
            >
              <BubblePreview preset={preset} className="h-5 w-10 shrink-0" />
              {preset.name}
            </DropdownMenuItem>
          ))}
        </StudioMenu>
      </DropdownMenu>
    </div>
  );
}
