import { useContext, type RefObject } from "react";
import { CreationContext } from "./creation/creation-dialog";
import {
  Pentagon, Scissors, Zap, Sparkles,
  ChevronDown,
  Hand,
  ImagePlus,
  LayoutGrid,
  Maximize,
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
import { sequenceTemplates } from "@/lib/comic/webtoon";
import { layouts, type BubbleLayer } from "@/lib/comic/model";
import { MangaTools } from "./bubbles/manga-controls";
import { MangaEditorContext } from "./bubbles/use-manga-editor";
import { BubbleToolbar } from "./bubbles/bubble-toolbar";
import type { CanvasTool } from "./comic-canvas";
import { IconButton, StudioMenu } from "./studio-controls";

type Props = {
  editor: ComicEditor;
  viewport: RefObject<HTMLDivElement | null>;
  tool: CanvasTool;
  readOnly?: boolean;
  setTool: (tool: CanvasTool) => void;
  showMeasurements: boolean;
  toggleMeasurements: () => void;
  scale: number;
  onZoom: (scale: number | null) => void;
  onImport: () => void;
  onPreviewBubble: (layer: BubbleLayer | null) => void;
};

const divider = <span aria-hidden="true" className="hidden @[455px]:block mx-0.5 h-5 w-px shrink-0 bg-border @[525px]:mx-1" />;
const toolSize = "size-7 @max-[375px]:size-6 @[525px]:size-8";

export function StudioToolbar({
  editor, viewport, tool, readOnly, setTool, showMeasurements, toggleMeasurements, scale, onZoom, onImport, onPreviewBubble,
}: Props) {
  const create = useContext(CreationContext);
  const manga = useContext(MangaEditorContext);
  const percent = Math.round(scale * 100);
  function addToPage(add: () => void) {
    if (readOnly) return;
    add();
    setTool("select");
  }

  return (
    <div className="@container flex items-center justify-center px-2 pb-3 sm:pb-4">
      <div
        role="group"
        aria-label="Outils du canevas"
        className="studio-toolbar flex max-w-full items-center gap-px overflow-x-auto rounded-lg border bg-background p-1.5 @max-[375px]:gap-0 @max-[375px]:px-1 @[525px]:gap-0.5"
      >
        <IconButton
          label="Annuler"
          className={toolSize}
          disabled={readOnly || !editor.canUndo}
          onClick={editor.undo}
        >
          <Undo2 />
        </IconButton>
        <IconButton
          label="Rétablir"
          className={toolSize}
          disabled={readOnly || !editor.canRedo}
          onClick={editor.redo}
        >
          <Redo2 />
        </IconButton>
        {divider}
        {manga?.mode ? <MangaTools /> : (
          <>
            <IconButton
              label="Sélection (V)"
              className={toolSize}
              disabled={readOnly}
              aria-pressed={tool === "select"}
              onClick={() => setTool("select")}
            >
              <MousePointer2 />
            </IconButton>
            <IconButton
              label="Déplacer la vue (H)"
              className={toolSize}
              disabled={readOnly}
              aria-pressed={tool === "pan"}
              onClick={() => setTool("pan")}
            >
              <Hand />
            </IconButton>
            <IconButton
              label="Afficher les cotes (M)"
              aria-keyshortcuts="M"
              aria-pressed={!readOnly && showMeasurements}
              className="hidden size-8 @[455px]:inline-flex"
              disabled={readOnly}
              onClick={toggleMeasurements}
            >
              <Ruler />
            </IconButton>
            {divider}
            <IconButton label="Ajouter une image" className={toolSize} disabled={readOnly} onClick={onImport}>
              <ImagePlus />
            </IconButton>
            <IconButton
              label="Ajouter un texte"
              className={toolSize}
              disabled={readOnly}
              onClick={() => addToPage(editor.addText)}
            >
              <Type />
            </IconButton>
            <BubbleToolbar
              page={editor.page}
              viewport={viewport}
              disabled={readOnly}
              onPreview={onPreviewBubble}
              onAdd={(preset, visible) => addToPage(() => editor.addBubble(preset, visible))}
            />
            <DropdownMenu disabled={readOnly}>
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
                <DropdownMenuItem onClick={() => create("newShape")}>
                  <Pentagon /> Case personnalisée
                </DropdownMenuItem>
                {editor.canEditFrame && (
                  <>
                    <DropdownMenuItem onClick={() => create("shape")}><Pentagon /> Modifier la forme</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => create("cut")}><Scissors /> Découper la case</DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator />
                {editor.comic.webtoon ? sequenceTemplates.map(({ id, name }) => (
                  <DropdownMenuItem key={id} onClick={() => addToPage(() => editor.addSequenceLayout(id))}>
                    <LayoutGrid /> {name}
                  </DropdownMenuItem>
                )) : layouts.map(({ id, name }) => (
                  <DropdownMenuItem key={id} onClick={() => addToPage(() => editor.addLayout(id))}>
                    <LayoutGrid /> {name}
                  </DropdownMenuItem>
                ))}
              </StudioMenu>
            </DropdownMenu>
            <IconButton label="Ajouter une onomatopée" className="size-7 gap-1 @max-[375px]:size-6 @[525px]:size-8 @[640px]:w-auto @[640px]:px-2" disabled={readOnly}
              onClick={() => create("sound")}>
              <Zap /><span className="hidden text-[11px] font-semibold @[640px]:inline">Onomatopées</span>
            </IconButton>
            <IconButton label="Effets et trames" className="size-7 gap-1 @max-[375px]:size-6 @[525px]:size-8 @[640px]:w-auto @[640px]:px-2" disabled={readOnly}
              onClick={() => create("effect")}>
              <Sparkles /><span className="hidden text-[11px] font-semibold @[640px]:inline">Effets</span>
            </IconButton>
          </>
        )}
        {divider}
        <IconButton
          label="Zoom arrière"
          className="hidden size-8 @[585px]:@max-[640px]:inline-flex @[700px]:inline-flex"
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
                className="h-7 min-w-12 cursor-pointer gap-0.5 rounded-[7px] px-1 text-[11px] tabular-nums @max-[330px]:min-w-8 @max-[330px]:[&_svg]:hidden @[525px]:h-8 @[525px]:min-w-16 @[525px]:gap-1 @[525px]:px-2 @[525px]:text-xs"
              />
            }
          >
            {percent} % <ChevronDown className="size-3 text-muted-foreground" />
          </DropdownMenuTrigger>
          <StudioMenu side="top" align="end">
            <DropdownMenuItem disabled={scale >= 2.5} onClick={() => onZoom(scale * 1.2)}>
              <Plus /> Zoom avant
            </DropdownMenuItem>
            <DropdownMenuItem disabled={scale <= 0.1} onClick={() => onZoom(scale / 1.2)}>
              <Minus /> Zoom arrière
            </DropdownMenuItem>
            <DropdownMenuItem onClick={toggleMeasurements} disabled={readOnly}>
              <Ruler /> {showMeasurements ? "Masquer les cotes" : "Afficher les cotes"}
            </DropdownMenuItem>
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
          className="hidden size-8 @[585px]:@max-[640px]:inline-flex @[700px]:inline-flex"
          disabled={scale >= 2.5}
          onClick={() => onZoom(scale * 1.2)}
        >
          <Plus />
        </IconButton>
      </div>
    </div>
  );
}
