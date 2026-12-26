import { SlidersHorizontal, X } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { PropertiesPanel } from "./properties-panel";
import { IconButton } from "./studio-controls";
import { useStudioIds } from "./studio-ids";

type Props = ComponentProps<typeof PropertiesPanel> & {
  open: boolean;
  onClose: () => void;
  readOnly: boolean;
};

export function Inspector({ open, onClose, readOnly, ...props }: Props) {
  const ids = useStudioIds();
  return (
    <aside id={ids.right} aria-label="Propriétés de la sélection"
      className={cn(
        "@container/inspector absolute inset-y-0 right-0 z-30 min-h-0 w-64 min-w-0 max-w-full flex-col border-l bg-background shadow-lg",
        "@min-[1040px]/canvas:static @min-[1040px]/canvas:z-auto @min-[1040px]/canvas:flex @min-[1040px]/canvas:w-auto @min-[1040px]/canvas:shadow-none",
        open ? "flex" : "hidden",
      )}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b pr-2 pl-4 text-[13px] font-semibold">
        <SlidersHorizontal aria-hidden="true" className="size-4 text-muted-foreground" /> Propriétés
        <IconButton label="Fermer les propriétés" className="ml-auto @min-[1040px]/canvas:hidden" onClick={onClose}>
          <X />
        </IconButton>
      </div>
      {readOnly ? (
        <p className="px-4 py-3 text-xs text-muted-foreground">Appliquez la proposition pour modifier cette page.</p>
      ) : <PropertiesPanel {...props} />}
    </aside>
  );
}
