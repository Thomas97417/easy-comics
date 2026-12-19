import { Check, CornerUpRight, Pencil, RotateCcw, Spline, Trash2 } from "lucide-react";
import { useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import type { BubbleAppearance } from "@/lib/comic/bubbles/presets";
import { moveBubbleTail } from "@/lib/comic/bubbles/tail-edit";
import type { BubbleLayer, LayerUpdate } from "@/lib/comic/model";
import { NumberField } from "../inspector-fields";
import { IconButton } from "../studio-controls";
import { MangaEditorContext } from "./use-manga-editor";

type Props = {
  layer: BubbleLayer;
  onChange: (patch: LayerUpdate) => void;
  onPreview?: (appearance: BubbleAppearance | null) => void;
};

export function MangaControls({ layer, onChange, onPreview }: Props) {
  const editor = useContext(MangaEditorContext);
  const [relief, setRelief] = useState<number>();
  const style = layer.bubbleStyle!;
  const mode = editor?.mode;
  function commit(value: number) {
    setRelief(undefined);
    onPreview?.(null);
    if (style.relief !== value) onChange({ bubbleStyle: { ...style, relief: value } });
  }
  return (
    <div className="space-y-2 border-t pt-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold">Tracé manga</h4>
        <IconButton
          label="Rétablir la forme manga"
          className="size-6"
          disabled={!style.mangaPoints || layer.locked}
          onClick={() => {
            editor?.choose();
            const bubbleStyle = style.tailShape === "none"
              ? { ...style, mangaPoints: undefined, mangaTail: undefined }
              : moveBubbleTail(layer, { mangaPoints: undefined });
            onChange({ bubbleStyle });
          }}
        >
          <RotateCcw className="size-3.5" />
        </IconButton>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Button
          variant={mode === "points" ? "default" : "outline"}
          size="sm" className="cursor-pointer gap-1.5 rounded-[7px] px-1 text-[11px]" disabled={!editor}
          onClick={() => editor?.choose(mode === "points" ? undefined : "points")}
        >
          {mode === "points" ? <Check /> : <Spline />}
          {mode === "points" ? "Terminer le tracé" : "Modifier la forme"}
        </Button>
        <Button
          variant={mode === "draw" ? "default" : "outline"}
          size="sm" className="cursor-pointer gap-1.5 rounded-[7px] px-1 text-[11px]" disabled={!editor}
          onClick={() => editor?.choose(mode === "draw" ? undefined : "draw")}
        >
          <Pencil /> {mode === "draw" ? "Annuler le tracé" : "Main levée"}
        </Button>
      </div>
      {mode && <p className="text-[11px] leading-relaxed text-muted-foreground">
        {mode === "draw"
          ? "Dessinez le nouveau contour sur la planche en un seul geste. Il se referme automatiquement."
          : "Déplacez les points ou cliquez sur le contour pour en ajouter. Sélectionnez un point pour créer un angle ou le retirer."}
      </p>}
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-medium text-muted-foreground">Irrégularité</span>
        <Slider
          label="Irrégularité du tracé" value={relief ?? style.relief} disabled={layer.locked}
          onValueChange={(n) => {
            setRelief(Number(n));
            const { fill, border, borderColor } = layer;
            onPreview?.({ fill, border, borderColor, bubbleStyle: { ...style, relief: Number(n) } });
          }}
          onValueCommitted={n => commit(Number(n))}
        />
        <div className="w-18 shrink-0">
          <NumberField label="Irrégularité du tracé" className="h-7" suffix="%" min={0} max={100}
            value={relief ?? style.relief} disabled={layer.locked} onCommit={commit} />
        </div>
      </div>
    </div>
  );
}

export function MangaTools() {
  const editor = useContext(MangaEditorContext);
  if (!editor) return null;
  const { mode, choose, selected, points, corner, remove } = editor;
  return (
    <>
      <IconButton label="Modifier les points" aria-pressed={mode === "points"} onClick={() => choose("points")}><Spline /></IconButton>
      <IconButton label="Dessiner à main levée" aria-pressed={mode === "draw"} onClick={() => choose("draw")}><Pencil /></IconButton>
      {mode === "points" ? (
        <>
          <IconButton label={selected?.corner ? "Arrondir le point" : "Créer un angle"} disabled={!selected} onClick={corner}>
            {selected?.corner ? <Spline /> : <CornerUpRight />}
          </IconButton>
          <IconButton label="Retirer le point" disabled={!selected || points.length <= 3} onClick={remove}>
            <Trash2 />
          </IconButton>
        </>
      ) : <span className="hidden px-2 text-xs text-muted-foreground @[500px]:inline">Tracez le contour sur la planche</span>}
      <Button size="sm" className="mx-1 cursor-pointer rounded-[7px] text-xs" onClick={() => choose()}>
        <Check /> Terminer
      </Button>
    </>
  );
}
