import { useState } from "react";
import { AlignCenter, AlignLeft, AlignRight, ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import type { Layer, LayerUpdate, TextLayer, TextOptions } from "@/lib/comic/model";
import { comicFonts } from "@/lib/comic/paint-text";
import { ImageAdjustmentButton } from "./image-adjustment-controls";
import { ChoiceField, ColorField, NumberField, TextField } from "./inspector-fields";
import { IconButton } from "./studio-controls";

type Props = {
  layer: Layer;
  adjustingImage: boolean;
  onChange: (patch: LayerUpdate) => void;
  onToggleImageAdjustment: () => void;
  onImport: () => void;
};
const fonts = (Object.keys(comicFonts) as TextOptions["font"][]).map((value) => ({
  value,
  name: comicFonts[value].name,
}));
const placements = [
  { value: "cover", name: "Remplir la case" },
  { value: "contain", name: "Afficher l’image entière" },
] as const;
const alignments = [
  { value: "left", label: "Texte à gauche", Icon: AlignLeft },
  { value: "center", label: "Centrer le texte", Icon: AlignCenter },
  { value: "right", label: "Texte à droite", Icon: AlignRight },
] as const;

export function TextAppearance({
  layer,
  onChange,
}: {
  layer: TextLayer;
  onChange: Props["onChange"];
}) {
  return (
    <section className="space-y-2.5 border-b px-4 py-4">
      <h3 className="text-[13px] font-semibold">Texte</h3>
      <TextField
        label="Contenu du texte"
        value={layer.text}
        editable={!layer.locked}
        multiline
        onCommit={(text) => onChange({ text })}
      />
      <ChoiceField
        label="Police"
        value={layer.font}
        options={fonts}
        onSelect={(font) => onChange({ font })}
        disabled={layer.locked}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label="Taille du texte"
          suffix="px"
          min={6}
          max={640}
          value={layer.fontSize}
          onCommit={(fontSize) => onChange({ fontSize })}
          disabled={layer.locked}
        />
        <ColorField
          label="Couleur du texte"
          value={layer.color}
          onCommit={(color) => onChange({ color })}
          disabled={layer.locked}
        />
      </div>
      <div role="group" aria-label="Alignement du texte" className="flex gap-1">
        {alignments.map(({ Icon, label, value }) => (
          <IconButton
            key={value}
            label={label}
            aria-pressed={layer.align === value}
            onClick={() => onChange({ align: value })}
            disabled={layer.locked}
          >
            <Icon />
          </IconButton>
        ))}
      </div>
    </section>
  );
}

export function AppearanceFields({
  layer,
  adjustingImage,
  onChange,
  onToggleImageAdjustment,
  onImport,
}: Props) {
  const [opacity, setOpacity] = useState<number>();
  const currentOpacity = opacity ?? layer.opacity;
  const isText = layer.kind === "text";
  const hasFill = layer.fill !== "transparent";
  return (
    <section className="space-y-3.5 border-b px-4 py-4">
      <h3 className="text-[13px] font-semibold">Apparence</h3>
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-medium">
          <span className="text-muted-foreground">Opacité</span>
          <span className="rounded-md bg-muted px-1.5 py-0.5 tabular-nums">{currentOpacity} %</span>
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
            onCommit={(border) => onChange({ border })}
            disabled={layer.locked}
          />
        </div>
      </div>
      {layer.kind !== "image" && (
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
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-muted-foreground">Coins arrondis</p>
            <div className="w-[85px]">
              <NumberField
                label="Rayon des coins"
                suffix="px"
                value={layer.radius}
                min={0}
                max={800}
                onCommit={(radius) => onChange({ radius })}
                disabled={layer.locked}
              />
            </div>
          </div>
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
