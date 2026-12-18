import { useContext, useState, type RefObject } from "react";
import {
  ArrowUpLeft,
  ChevronDown,
  Ellipsis,
  Layers,
  LockKeyhole,
  Pencil,
  Pentagon,
  Plus,
  Scissors,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { CreationContext } from "../creation/creation-dialog";
import { AddToPanelMenu } from "../creation/panel-controls";
import { IconButton, StudioMenu } from "../studio-controls";
import { PanelLayerList, type PanelMenuProps } from "./layer-list";
import { usePanelBar } from "./use-panel-bar";

type Props = PanelMenuProps & {
  viewport: RefObject<HTMLDivElement | null>;
  scale: number;
  dragging: boolean;
  adjusting: boolean;
  onImport: (id: string, inside?: boolean) => void;
  onEditImage: (id: string) => void;
  onProperties: () => void;
};

const buttonClass = "h-8 gap-1.5 rounded-md px-2 text-xs font-medium";
// Keep the layer list anchored under the pointer when a lock replaces the action.
const actionClass = cn(buttonClass, "w-22");

export function PanelToolbar({
  viewport,
  scale,
  dragging,
  adjusting,
  onImport,
  onEditImage,
  onProperties,
  ...menu
}: Props) {
  const { frame, editor, members, onSelect, onPreview } = menu;
  const ref = usePanelBar(frame, scale, viewport);
  const [side, setSide] = useState<"left" | "right" | "top" | "bottom">();
  const [sorting, setSorting] = useState(false);
  const create = useContext(CreationContext);
  const child = editor.layer?.id !== frame.id ? editor.layer : undefined;
  const locked = child?.locked ?? !editor.canEditFrame;

  function changeOpen(next: boolean) {
    const bar = ref.current;
    if (!next || !bar) {
      setSide(undefined);
      setSorting(false);
      onPreview();
      return;
    }
    const bounds = bar.getBoundingClientRect();
    const available = window.innerWidth - bounds.right;
    // Keep the artwork visible beside the list, or open away from it on phones.
    if (Math.max(available, bounds.left) > 370) setSide(available > bounds.left ? "right" : "left");
    else setSide(bar.dataset.position === "above" ? "top" : "bottom");
  }

  function edit() {
    if (child?.kind === "image") onEditImage(child.id);
    else if (child?.kind === "effect") create("editEffect");
    else if (child?.kind === "text" && child.sound) create("editSound");
    else onProperties();
  }

  return (
    <div
      ref={ref}
      role="group"
      aria-label="Outils de la case"
      onPointerDown={(event) => event.stopPropagation()}
      className={cn(
        "absolute z-20 flex items-center gap-0.5 whitespace-nowrap rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg",
        dragging && "invisible",
      )}
    >
      {child && (
        <Button
          variant="ghost"
          title="Revenir à la case (Échap)"
          className={buttonClass}
          onClick={() => onSelect(frame.id)}
        >
          <ArrowUpLeft className="text-brand" /> Case
        </Button>
      )}
      {members.length > 0 && (
        <Popover
          open={!!side}
          onOpenChange={(open, details) => {
            if (sorting && details.reason === "escape-key") {
              // Let the drag sensor on document cancel the move without closing the list.
              details.cancel();
              details.allowPropagation();
              details.event.preventDefault();
              return;
            }
            changeOpen(open);
          }}
        >
          <PopoverTrigger render={<Button variant="ghost" className={buttonClass} />}>
            <Layers className="size-3.5" /> {members.length} {members.length > 1 ? "calques" : "calque"}
            <ChevronDown className="size-3" />
          </PopoverTrigger>
          <PopoverContent
            anchor={ref}
            side={side}
            sideOffset={9}
            className="max-h-[min(60dvh,var(--available-height))] w-[22rem] max-w-[calc(100vw-1rem)] gap-1 rounded-xl p-1.5 shadow-xl"
          >
            <PanelLayerList
              {...menu}
              manage={{ sorting, setSorting }}
              onSelect={(id) => {
                changeOpen(false);
                onSelect(id);
              }}
            />
          </PopoverContent>
        </Popover>
      )}
      {locked ? (
        <span className="inline-flex h-8 w-22 items-center justify-center gap-1 whitespace-normal text-xs leading-3.5 text-muted-foreground">
          <LockKeyhole className="size-3.5 shrink-0" />
          <span>{child || frame.locked ? "Verrouillé" : "Calque verrouillé"}</span>
        </span>
      ) : adjusting ? null : child ? (
        <Button variant="secondary" className={actionClass} onClick={edit}>
          <Pencil className="size-3.5" /> Modifier
        </Button>
      ) : (
        <AddToPanelMenu editor={editor} onImport={onImport}>
          <Button variant="secondary" className={actionClass}>
            <Plus className="size-3.5" /> Ajouter
          </Button>
        </AddToPanelMenu>
      )}
      {!child && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <IconButton label="Options de la case">
                <Ellipsis />
              </IconButton>
            }
          />
          <StudioMenu align="end">
            <DropdownMenuItem onClick={onProperties}>
              <SlidersHorizontal /> Propriétés de la case
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!editor.canEditFrame} onClick={() => create("shape")}>
              <Pentagon /> Modifier la forme
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!editor.canEditFrame} onClick={() => create("cut")}>
              <Scissors /> Découper la case
            </DropdownMenuItem>
          </StudioMenu>
        </DropdownMenu>
      )}
    </div>
  );
}
