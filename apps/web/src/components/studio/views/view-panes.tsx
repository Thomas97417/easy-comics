import { Activity, useId, useState, type ReactNode } from "react";
import { clamp } from "@/lib/comic/geometry";
import { cn } from "@/lib/utils";
import { StudioResizeHandle } from "../studio-resize-handle";
import type { StudioView, StudioViews } from "./use-studio-views";

type Props = { views: StudioViews } & Record<StudioView, ReactNode>;

export function ViewPanes({ views, ...panes }: Props) {
  const id = useId();
  const [share, setShare] = useState(0.44);
  const { left, width, showing } = views;
  const min = 344;
  const max = width - min - 1;
  const value = left ? clamp(Math.round(width * share), min, max) : 0;
  return (
    <div ref={views.ref} className="grid min-h-0 min-w-0 grid-cols-1 grid-rows-1"
      style={left ? { gridTemplateColumns: value + "px 1px minmax(0,1fr)" } : undefined}>
      {(["chat", "canvas", "script", "preview"] as const).map(view => {
        const active = showing(view);
        // Le chat traite les réponses en arrière-plan. Le canevas conserve le zoom et la sélection.
        if (!active && view !== "canvas" && view !== "chat") return null;
        return (
          <div key={view} id={id + view} data-view={view} hidden={!active}
            className={cn("row-start-1 min-h-0 min-w-0", left && left !== view ? "col-start-3" : "col-start-1",
              active && "grid grid-cols-1 grid-rows-1", view === "canvas" && "@container/canvas",
              view === "script" && "@container/script")}>
            {view === "canvas" ? (
              <Activity mode={active ? "visible" : "hidden"}>{panes.canvas}</Activity>
            ) : panes[view]}
          </div>
        );
      })}
      {left && (
        <div className="relative z-20 col-start-2 row-start-1 bg-border">
          <StudioResizeHandle orientation="vertical" label="Redimensionner les vues" controls={id + left}
            min={min} max={max} value={value} onResize={next => setShare(next / width)}
            className="absolute inset-y-0 left-1/2 w-3 -translate-x-1/2 before:left-1/2 after:left-1/2 after:-translate-x-1/2" />
        </div>
      )}
    </div>
  );
}
