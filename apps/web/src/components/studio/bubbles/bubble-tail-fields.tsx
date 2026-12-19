import { bubbleLayout } from "@/lib/comic/bubbles/layout";
import type { BubbleStyle } from "@/lib/comic/bubbles/style";
import { bubbleTailSettings } from "@/lib/comic/bubbles/tail-base";
import { moveBubbleTail } from "@/lib/comic/bubbles/tail-edit";
import type { BubbleLayer } from "@/lib/comic/model";
import type { NumberFieldOptions } from "../use-number-field";
import { ChoiceField, NumberField } from "../inspector-fields";

const tailShapes = [
  { value: "pointed", name: "Pointue" },
  { value: "curved", name: "Courbe" },
  { value: "lightning", name: "Éclair" },
  { value: "dots", name: "Pastilles" },
  { value: "none", name: "Sans queue" },
] as const;

const tailSides = [
  { value: "bottom", name: "Bas" },
  { value: "top", name: "Haut" },
  { value: "left", name: "Gauche" },
  { value: "right", name: "Droite" },
] as const;

type TailDimension = {
  key: "tailPosition" | "tailWidth" | "tailTip" | "tailReach";
  name: string;
  label: string;
  min?: number;
  max?: number;
};

const tailDimensions: TailDimension[] = [
  { key: "tailPosition", name: "Attache", label: "Position de l’attache", min: 0, max: 100 },
  { key: "tailWidth", name: "Largeur", label: "Largeur de la base", min: 4, max: 100 },
  { key: "tailTip", name: "Pointe latérale", label: "Position latérale de la pointe" },
  { key: "tailReach", name: "Profondeur", label: "Profondeur de la pointe" },
];

type Props = {
  layer: BubbleLayer;
  onChange: (patch: Partial<BubbleStyle>) => void;
  styleNumber: (key: TailDimension["key"]) => Pick<NumberFieldOptions, "onPreview" | "onCommit">;
};

export function BubbleTailFields({ layer, onChange, styleNumber }: Props) {
  const values = bubbleTailSettings(bubbleLayout(layer));
  const hasTail = values.tailShape !== "none";
  return (
    <section className="space-y-2.5 border-b px-4 py-4">
      <h3 className="text-[13px] font-semibold">Queue</h3>
      <div className="grid grid-cols-2 gap-2">
        <ChoiceField
          label="Forme de la queue"
          value={values.tailShape}
          options={tailShapes}
          onSelect={(tailShape) => onChange({ tailShape })}
          disabled={layer.locked}
        />
        {hasTail && (
          <ChoiceField
            label="Côté de la queue"
            value={values.tailSide}
            options={tailSides}
            onSelect={(tailSide) => onChange(moveBubbleTail(layer, { tailSide }))}
            disabled={layer.locked}
          />
        )}
      </div>
      {hasTail && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {tailDimensions.map(({ key, name, label, min, max }) => (
              <div key={key} className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">{name}</p>
                <NumberField
                  label={label}
                  suffix="%"
                  min={min}
                  max={max}
                  value={values[key]}
                  {...styleNumber(key)}
                  disabled={layer.locked}
                />
              </div>
            ))}
          </div>
          {!layer.locked && !layer.hidden && (
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Faites glisser la poignée centrale pour déplacer la queue autour de la bulle.
              Les ronds règlent la base et le losange déplace la pointe.
            </p>
          )}
        </>
      )}
    </section>
  );
}
