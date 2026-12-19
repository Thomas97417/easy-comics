import { Checkbox } from "@/components/ui/checkbox";
import { moveBubbleTail } from "@/lib/comic/bubbles/tail-edit";
import { bubbleStyleOf } from "@/lib/comic/bubbles/style";
import type { BubbleStyle } from "@/lib/comic/bubbles/style";
import type { BubbleLayer, LayerUpdate } from "@/lib/comic/model";
import { ChoiceField, ColorField, NumberField } from "../inspector-fields";
import { useLayerNumber } from "../number-preview";
import { BubbleTailFields } from "./bubble-tail-fields";

const shapes = [
  { value: "rounded", name: "Arrondie" },
  { value: "oval", name: "Ovale" },
  { value: "rectangle", name: "Rectangle" },
  { value: "cloud", name: "Nuage" },
  { value: "burst", name: "Éclat" },
  { value: "manga", name: "Manga" },
  { value: "double", name: "Double" },
] as const;

const outlines = [
  { value: "solid", name: "Continu" },
  { value: "dashed", name: "Tirets" },
  { value: "dotted", name: "Pointillé" },
  { value: "pencil", name: "Crayon" },
] as const;

const reliefLabels: Partial<Record<BubbleStyle["shape"], string>> = {
  cloud: "Profondeur des ondulations",
  burst: "Profondeur des pointes",
};

export function BubbleFields({ layer, onChange }: { layer: BubbleLayer; onChange: (patch: LayerUpdate) => void }) {
  const style = bubbleStyleOf(layer);
  const number = useLayerNumber(layer.id, onChange);
  const styleNumber = (key: keyof BubbleStyle) =>
    number((value) => ({
      bubbleStyle: key === "tailPosition" ? moveBubbleTail(layer, { tailPosition: value }) : { ...style, [key]: value },
    }));
  const hasFill = layer.fill !== "transparent";
  const reliefLabel = reliefLabels[style.shape];

  function changeStyle(patch: Partial<BubbleStyle>) {
    if (Object.entries(patch).some(([key, value]) => style[key as keyof BubbleStyle] !== value)) {
      onChange({ bubbleStyle: { ...style, ...patch } });
    }
  }

  return (
    <>
      <section className="space-y-2.5 border-b px-4 py-4">
        <h3 className="text-[13px] font-semibold">Forme et contour</h3>
        <ChoiceField
          label="Forme de la bulle"
          value={style.shape}
          options={shapes}
          onSelect={(shape) => changeStyle({ shape })}
          disabled={layer.locked}
        />
        {style.shape === "rounded" && (
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-muted-foreground">Rayon des coins</p>
            <div className="w-22">
              <NumberField
                label="Rayon des coins de la bulle"
                value={style.cornerRadius}
                suffix="px"
                min={0}
                max={4000}
                {...styleNumber("cornerRadius")}
                disabled={layer.locked}
              />
            </div>
          </div>
        )}
        {reliefLabel && (
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-muted-foreground">{reliefLabel}</p>
            <div className="w-22">
              <NumberField
                label={reliefLabel}
                value={style.relief}
                suffix="%"
                min={0}
                max={100}
                {...styleNumber("relief")}
                disabled={layer.locked}
              />
            </div>
          </div>
        )}
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">Contour</p>
          <ChoiceField
            label="Style du contour"
            value={style.outline}
            options={outlines}
            onSelect={(outline) => changeStyle({ outline })}
            disabled={layer.locked}
          />
          <div className="grid grid-cols-2 gap-2">
            <ColorField
              label="Couleur du contour"
              value={layer.borderColor}
              onCommit={(borderColor) => onChange({ borderColor })}
              disabled={layer.locked}
            />
            <NumberField
              label="Épaisseur du contour"
              value={layer.border}
              suffix="px"
              min={0}
              max={200}
              {...number((border) => ({ border }))}
              disabled={layer.locked}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 items-center gap-2">
          <label className="flex min-h-8 items-center gap-2 text-[11px] font-medium text-muted-foreground">
            <Checkbox
              aria-label="Fond de la bulle"
              className="rounded-sm"
              checked={hasFill}
              onCheckedChange={(checked) => onChange({ fill: checked ? "#ffffff" : "transparent" })}
              disabled={layer.locked}
            />
            Fond
          </label>
          {hasFill && (
            <ColorField
              label="Couleur du fond de la bulle"
              value={layer.fill}
              onCommit={(fill) => onChange({ fill })}
              disabled={layer.locked}
            />
          )}
        </div>
      </section>
      <BubbleTailFields layer={layer} onChange={changeStyle} styleNumber={styleNumber} />
    </>
  );
}
