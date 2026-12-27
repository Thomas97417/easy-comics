import { useState, type ReactNode } from "react";
import { StudioResizeHandle } from "./studio-resize-handle";
import { useStudioIds } from "./studio-ids";
import type { StudioPanels } from "./use-studio-panels";

type Props = {
  left: ReactNode;
  right: ReactNode;
  children: ReactNode;
  panels: StudioPanels;
};

export function StudioLayout({ left, right, children, panels }: Props) {
  const ids = useStudioIds();
  const [requested, setRequested] = useState({ left: 0, right: 0 });
  const { minPanel, extra } = panels;
  const hasLeft = panels.layers === "docked";
  const hasRight = panels.properties === "docked";
  // Garder les largeurs choisies, même si un panneau est masqué ou si le volet rétrécit.
  const wantedLeft = hasLeft ? requested.left : 0;
  const wantedRight = hasRight ? requested.right : 0;
  const fit = Math.min(1, extra / Math.max(1, wantedLeft + wantedRight));
  const leftExtra = Math.floor(wantedLeft * fit);
  const rightExtra = Math.floor(wantedRight * fit);
  const columns = [
    hasLeft && minPanel + leftExtra + "px",
    "minmax(0, 1fr)",
    hasRight && minPanel + rightExtra + "px",
  ].filter(Boolean).join(" ");

  return (
    <div className="studio-layout relative grid min-h-0 min-w-0" style={{ gridTemplateColumns: columns }}>
      {left}
      <div className="relative grid min-h-0 min-w-0 grid-cols-1 grid-rows-1">
        {hasLeft && (
          <StudioResizeHandle
            orientation="vertical"
            label="Redimensionner le panneau de gauche"
            controls={ids.left}
            min={minPanel}
            max={minPanel + extra - rightExtra}
            value={minPanel + leftExtra}
            onResize={value => setRequested({ left: value - minPanel, right: hasRight ? rightExtra : requested.right })}
            className="absolute inset-y-0 -left-px w-3 before:left-0 after:left-0"
          />
        )}
        {children}
        {hasRight && (
          <StudioResizeHandle
            orientation="vertical"
            label="Redimensionner le panneau de droite"
            controls={ids.right}
            reverse
            min={minPanel}
            max={minPanel + extra - leftExtra}
            value={minPanel + rightExtra}
            onResize={value => setRequested({ left: hasLeft ? leftExtra : requested.left, right: value - minPanel })}
            className="absolute inset-y-0 -right-px w-3 before:right-0 after:right-0"
          />
        )}
      </div>
      {right}
      {panels.drawer && (
        <button type="button" aria-label="Fermer le panneau" className="absolute inset-0 z-20 bg-foreground/15"
          onClick={panels.closeDrawer} />
      )}
    </div>
  );
}
