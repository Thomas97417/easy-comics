import { useRef } from "react";
import { beatTypes } from "@my-better-t-app/backend/story-plan";
import { DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import type { Point } from "@/lib/comic/geometry";
import type { Beat, StoryThread } from "@/lib/comic/story/plan";
import { StudioMenu } from "../../studio-controls";
import { colors, symbols } from "./palette";

type Props = {
  point: Point;
  thread: StoryThread;
  choose: (type: Beat["type"]) => void;
  dismiss: () => void;
};

export function CardTypeMenu({ point, thread, choose, dismiss }: Props) {
  const anchor = useRef<HTMLSpanElement>(null);
  const color = colors[thread.color];
  return (
    <>
      <span ref={anchor} aria-hidden="true" className="pointer-events-none absolute size-3 -translate-1/2 rounded-full ring-2 ring-card"
        style={{ left: point.x, top: point.y, backgroundColor: color }} />
      <DropdownMenu open onOpenChange={open => { if (!open) dismiss(); }}>
        <StudioMenu anchor={anchor} side="right" align="center" sideOffset={10} collisionPadding={10}
          aria-label="Type de la nouvelle carte" finalFocus={false} className="w-48 rounded-xl">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="mb-1 border-b">
              <span className="block font-semibold text-foreground">Nouvelle carte</span>
              <span className="mt-1 flex items-center gap-1.5 text-[11px]">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <span className="truncate">{thread.name}</span>
              </span>
            </DropdownMenuLabel>
            {beatTypes.map(type => {
              const Icon = symbols[type];
              return (
                <DropdownMenuItem key={type} onClick={() => choose(type)}
                  className="gap-2.5 font-medium focus:bg-accent focus:text-accent-foreground pointer-coarse:min-h-10">
                  <Icon aria-hidden="true" style={{ color }} />{type}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </StudioMenu>
      </DropdownMenu>
    </>
  );
}
