import { ChevronDown, Eye, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useContext, useLayoutEffect } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { adjustmentRanges, normalizeAdjustments, type Adjustment } from "@/lib/comic/image-adjustments";
import type { ImageLayer, LayerUpdate } from "@/lib/comic/model";
import { NumberField } from "../inspector-fields";
import { LayerPreview, useLayerNumber, useLayerPreview } from "../number-preview";
import { IconButton } from "../studio-controls";

type Props = { layer: ImageLayer; onChange: (patch: LayerUpdate) => void };
const originalImage = { adjustments: undefined };

function Controls({ layer, onChange }: Props) {
  const values = normalizeAdjustments(layer.adjustments);
  const number = useLayerNumber(layer.id, onChange);
  const preview = useLayerPreview(layer.id);
  const draft = useContext(LayerPreview)?.find(edit => edit.id === layer.id)?.patch;
  const original = draft === originalImage;
  useLayoutEffect(() => () => preview(null), [preview, layer.adjustments]);

  function control(key: Adjustment) {
    const { label, min, max, initial, unit } = adjustmentRanges[key];
    const limits = {
      min: key === "white" ? (values?.black ?? 0) + 1 : min,
      max: key === "black" ? (values?.white ?? 255) - 1 : max,
    };
    const field = number(value => ({ adjustments: normalizeAdjustments({ ...values, [key]: value }) }));
    const current = values?.[key] ?? initial;
    const value = draft && !original && "adjustments" in draft ? (draft.adjustments?.[key] ?? initial) : current;
    const fixed = limits.min === limits.max;
    const disabled = layer.locked || original || fixed;
    return (
      <div key={key} className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span>{label}</span>
          <NumberField label={`Valeur · ${label}`} suffix={unit} className="h-6 w-16 pr-5 pl-1 text-right"
            value={value} disabled={disabled} {...limits} {...field} />
        </div>
        <Slider label={label} value={value} min={fixed ? min : limits.min} max={fixed ? max : limits.max}
          disabled={disabled} onValueChange={next => field.onPreview(Number(next))}
          onPointerCancel={() => preview(null)}
          onValueCommitted={next => {
            preview(null);
            if (Number(next) !== current) field.onCommit(Number(next));
          }} />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-4 text-[11px] font-medium">
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2">
          <Switch aria-label="Noir et blanc" disabled={layer.locked || original} checked={!!values?.grayscale}
            onCheckedChange={grayscale => onChange({ adjustments: normalizeAdjustments({ ...values, grayscale }) })} />
          Noir et blanc
        </label>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" aria-pressed={original} disabled={!values}
            className="h-7 rounded-md text-[11px] aria-pressed:bg-accent aria-pressed:text-primary"
            onClick={() => preview(original ? null : originalImage)}>
            <Eye /> Original
          </Button>
          <IconButton label="Réinitialiser les réglages de l’image" className="size-7"
            disabled={layer.locked || !values} onClick={() => onChange({ adjustments: undefined })}>
            <RotateCcw />
          </IconButton>
        </div>
      </div>
      {(["brightness", "contrast", "saturation", "hue", "blur"] as const).map(control)}
      <details className="space-y-4">
        <summary className="cursor-pointer text-xs">Niveaux</summary>
        {control("black")}
        {control("white")}
      </details>
    </div>
  );
}

export function ImageAdjustments(props: Props) {
  return (
    <Collapsible className="border-b px-4">
      <CollapsibleTrigger aria-description={props.layer.adjustments ? "Réglages actifs" : undefined}
        className="group flex w-full cursor-pointer items-center gap-2 py-3.5 text-[13px] font-semibold">
        <SlidersHorizontal className="size-4" /> Réglages de l’image
        {props.layer.adjustments && <span className="size-1.5 rounded-full bg-brand" />}
        <ChevronDown className="ml-auto size-4 transition-transform group-aria-expanded:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent><Controls {...props} /></CollapsibleContent>
    </Collapsible>
  );
}
