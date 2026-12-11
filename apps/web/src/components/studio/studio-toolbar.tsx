import {
  ChevronDown,
  Hand,
  ImagePlus,
  LayoutGrid,
  Maximize,
  MessageSquare,
  Minus,
  MousePointer2,
  Plus,
  Redo2,
  Ruler,
  Square,
  Type,
  Undo2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { layouts } from "@/lib/comic/model";
import type { CanvasTool } from "./comic-canvas";
import { PageMarginButton } from "./page-margin-controls";
import { IconButton, StudioMenu } from "./studio-controls";

type Props = {
  editor: ComicEditor;
  tool: CanvasTool;
  setTool: (tool: CanvasTool) => void;
  showMeasurements: boolean;
  toggleMeasurements: () => void;
  scale: number;
  onZoom: (scale: number | null) => void;
  onImport: () => void;
};

const divider = <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-border sm:mx-1" />;
const toolSize = "size-7 sm:size-8";

export function StudioToolbar({
  editor, tool, setTool, showMeasurements, toggleMeasurements, scale, onZoom, onImport,
}: Props) {
  const percent = Math.round(scale * 100);
  function addToPage(add: () => void) {
    add();
    setTool("select");
  }

  return (
    <div className="flex items-center justify-center px-2 pb-3 sm:pb-4">
      <div
        role="group"
        aria-label="Outils du canevas"
        className="studio-toolbar flex max-w-full items-center gap-px overflow-x-auto rounded-xl border bg-background p-1.5 sm:gap-0.5"
      >
        <IconButton
          label="Annuler"
          className={toolSize}
          disabled={!editor.canUndo}
          onClick={editor.undo}
        >
          <Undo2 />
        </IconButton>
        <IconButton
          label="Rétablir"
          className={toolSize}
          disabled={!editor.canRedo}
          onClick={editor.redo}
        >
          <Redo2 />
        </IconButton>
        {divider}
        <IconButton
          label="Sélection (V)"
          className={toolSize}
          aria-pressed={tool === "select"}
          onClick={() => setTool("select")}
        >
          <MousePointer2 />
        </IconButton>
        <IconButton
          label="Déplacer la vue (H)"
          className={toolSize}
          aria-pressed={tool === "pan"}
          onClick={() => setTool("pan")}
        >
          <Hand />
        </IconButton>
        <IconButton
          label="Afficher les cotes (M)"
          aria-keyshortcuts="M"
          aria-pressed={showMeasurements}
          className={toolSize}
          onClick={toggleMeasurements}
        >
          <Ruler />
        </IconButton>
        <PageMarginButton page={editor.page} onChange={(margin) => editor.updatePage({ margin })} />
        {divider}
        <IconButton label="Ajouter une image" className={toolSize} onClick={onImport}>
          <ImagePlus />
        </IconButton>
        <IconButton
          label="Ajouter un texte"
          className={toolSize}
          onClick={() => addToPage(editor.addText)}
        >
          <Type />
        </IconButton>
        <IconButton
          label="Ajouter une bulle"
          className={toolSize}
          onClick={() => addToPage(editor.addBubble)}
        >
          <MessageSquare />
        </IconButton>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <IconButton label="Ajouter des cases" className={toolSize}>
                <LayoutGrid />
              </IconButton>
            }
          />
          <StudioMenu side="top">
            <DropdownMenuItem onClick={() => addToPage(editor.addPanel)}>
              <Square /> Ajouter une case
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {layouts.map(({ id, name }) => (
              <DropdownMenuItem key={id} onClick={() => addToPage(() => editor.addLayout(id))}>
                <LayoutGrid /> {name}
              </DropdownMenuItem>
            ))}
          </StudioMenu>
        </DropdownMenu>
        {divider}
        <IconButton
          label="Zoom arrière"
          className={toolSize}
          disabled={scale <= 0.1}
          onClick={() => onZoom(scale / 1.2)}
        >
          <Minus />
        </IconButton>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Zoom à ${percent} %`}
            render={
              <Button
                type="button"
                variant="ghost"
                className="h-7 min-w-12 cursor-pointer gap-0.5 rounded-[7px] px-1 text-[11px] tabular-nums sm:h-8 sm:min-w-16 sm:gap-1 sm:px-2 sm:text-xs"
              />
            }
          >
            {percent} % <ChevronDown className="size-3 text-muted-foreground" />
          </DropdownMenuTrigger>
          <StudioMenu side="top" align="end">
            <DropdownMenuItem onClick={() => onZoom(null)}>
              <Maximize /> Adapter à l’écran
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {[25, 50, 75, 100, 150, 200].map((zoom) => (
              <DropdownMenuItem key={zoom} onClick={() => onZoom(zoom / 100)}>
                {zoom} %
              </DropdownMenuItem>
            ))}
          </StudioMenu>
        </DropdownMenu>
        <IconButton
          label="Zoom avant"
          className={toolSize}
          disabled={scale >= 2.5}
          onClick={() => onZoom(scale * 1.2)}
        >
          <Plus />
        </IconButton>
      </div>
    </div>
  );
}
