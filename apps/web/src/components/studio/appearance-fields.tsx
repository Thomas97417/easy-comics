import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import type { Layer, LayerUpdate } from "@/lib/comic/model";
import { ImageAdjustmentButton } from "./image-adjustment-controls";
import { ChoiceField, ColorField, NumberField } from "./inspector-fields";
import { useLayerNumber } from "./number-preview";

type Props = {
  layer: Layer;
  adjustingImage: boolean;
  onChange: (patch: LayerUpdate) => void;
  onToggleImageAdjustment: () => void;
  onImport: () => void;
};
const placements = [
  { value: "cover", name: "Remplir la case" },
  { value: "contain", name: "Afficher l’image entière" },
] as const;

export function AppearanceFields({
  layer,
  adjustingImage,
  onChange,
  onToggleImageAdjustment,
  onImport,
}: Props) {
  const [opacity, setOpacity] = useState<number>();
  const number = useLayerNumber(layer.id, onChange);
  const opacityField = number((opacity) => ({ opacity }));
  const currentOpacity = opacity ?? layer.opacity;
  const isText = layer.kind === "text";
  const hasFill = layer.fill !== "transparent";
  return (
    <section className="space-y-3.5 border-b px-4 py-4">
      <h3 className="text-[13px] font-semibold">Apparence</h3>
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-medium">
          <span className="text-muted-foreground">Opacité</span>
          <NumberField
            label="Opacité en pourcentage"
            className="h-6 w-16 pr-5 pl-1 text-right"
            value={currentOpacity}
            suffix="%"
            min={0}
            max={100}
            disabled={layer.locked}
            onPreview={(value) => {
              setOpacity(value ?? undefined);
              opacityField.onPreview(value);
            }}
            onCommit={opacityField.onCommit}
          />
        </div>
        <Slider
          label="Opacité"
          value={currentOpacity}
          disabled={layer.locked}
          onValueChange={(value) => setOpacity(Number(value))}
          onValueCommitted={(value) => {
            setOpacity(undefined);
            onChange({ opacity: Number(value) });
          }}
        />
      </div>
      {layer.kind !== "bubble" && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">Contour</p>
          <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-2">
            <ColorField
              label="Couleur du contour"
              value={layer.borderColor}
              onCommit={(borderColor) => onChange({ borderColor })}
              disabled={layer.locked}
            />
            <NumberField
              label="Épaisseur du contour"
              suffix="px"
              value={layer.border}
              min={0}
              max={200}
              {...number((border) => ({ border }))}
              disabled={layer.locked}
            />
          </div>
        </div>
      )}
      {layer.kind !== "image" && layer.kind !== "bubble" && layer.kind !== "effect" && (
        <div className="space-y-1.5">
          {isText ? (
            <label className="flex min-h-8 items-center gap-2 text-[11px] font-medium text-muted-foreground">
              <Checkbox
                aria-label="Fond du texte"
                className="rounded-sm"
                checked={hasFill}
                onCheckedChange={(checked) => onChange({ fill: checked ? "#ffffff" : "transparent" })}
                disabled={layer.locked}
              />
              Fond
            </label>
          ) : (
            <p className="text-[11px] font-medium text-muted-foreground">Fond</p>
          )}
          {(!isText || hasFill) && (
            <ColorField
              label="Couleur du fond du calque"
              value={layer.fill}
              onCommit={(fill) => onChange({ fill })}
              disabled={layer.locked}
            />
          )}
        </div>
      )}
      {layer.kind === "image" || layer.kind === "panel" ? (
        <div className="space-y-3.5">
          {!layer.polygon && <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-muted-foreground">Coins arrondis</p>
            <div className="w-[85px]">
              <NumberField
                label="Rayon des coins"
                suffix="px"
                value={layer.radius}
                min={0}
                max={800}
                {...number((radius) => ({ radius }))}
                disabled={layer.locked}
              />
            </div>
          </div>}
          {layer.kind === "image" && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-muted-foreground">Ajustement</p>
              <ChoiceField
                label="Ajustement de l’image"
                value={layer.imagePlacement ? undefined : layer.fit}
                options={placements}
                onSelect={(fit) => onChange({ fit, imagePlacement: undefined })}
                disabled={layer.locked}
              />
              <ImageAdjustmentButton
                adjusting={adjustingImage}
                className="w-full"
                disabled={layer.locked || layer.hidden}
                onToggle={onToggleImageAdjustment}
              />
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            className="w-full cursor-pointer rounded-[7px]"
            onClick={onImport}
            disabled={layer.locked}
          >
            <ImagePlus className="size-3.5" />{" "}
            {layer.kind === "image" ? "Remplacer l’image" : "Importer dans la case"}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
