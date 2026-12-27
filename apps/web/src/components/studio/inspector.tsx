import { SlidersHorizontal, X } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { PropertiesPanel } from "./properties-panel";
import { IconButton } from "./studio-controls";
import { useStudioIds } from "./studio-ids";
import type { PanelPosition } from "./use-studio-panels";

type Props = ComponentProps<typeof PropertiesPanel> & {
  position: PanelPosition;
  onClose: () => void;
  readOnly: boolean;
};

export function Inspector({ position, onClose, readOnly, ...props }: Props) {
  const ids = useStudioIds();
  return (
    <aside id={ids.right} aria-label="Propriétés de la sélection"
      hidden={position === "closed"}
      className={cn(
        "@container/inspector min-h-0 min-w-0 flex-col border-l bg-background",
        position === "closed" ? "hidden" : "flex",
        position === "drawer" && "absolute inset-y-0 right-0 z-30 w-64 max-w-full shadow-lg",
      )}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b pr-2 pl-4 text-[13px] font-semibold">
        <SlidersHorizontal aria-hidden="true" className="size-4 text-muted-foreground" /> Propriétés
        {position === "drawer" && (
          <IconButton label="Fermer les propriétés" className="ml-auto" onClick={onClose}>
            <X />
          </IconButton>
        )}
      </div>
      {readOnly ? (
        <p className="px-4 py-3 text-xs text-muted-foreground">Appliquez la proposition pour modifier cette page.</p>
      ) : <PropertiesPanel {...props} />}
    </aside>
  );
}
