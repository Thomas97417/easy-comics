import { bubbleLayout } from "@/lib/comic/bubbles/layout";
import type { BubbleStyle } from "@/lib/comic/bubbles/style";
import { bubbleTailBase } from "@/lib/comic/bubbles/tail-base";
import type { BubbleLayer } from "@/lib/comic/model";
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
};

export function BubbleTailFields({ layer, onChange }: Props) {
  const layout = bubbleLayout(layer);
  const { style, span, depth, tip, reach } = layout;
  const hasTail = style.tailShape !== "none";
  const { left, right } = bubbleTailBase(layout);
  const values = {
    tailPosition: ((left + right) / (2 * span)) * 100,
    tailWidth: ((right - left) / span) * 100,
    tailTip: (tip.x / span) * 100,
    tailReach: (reach / depth) * 100,
  };
  return (
    <section className="space-y-2.5 border-b px-4 py-4">
      <h3 className="text-[13px] font-semibold">Queue</h3>
      <div className="grid grid-cols-2 gap-2">
        <ChoiceField
          label="Forme de la queue"
          value={style.tailShape}
          options={tailShapes}
          onSelect={(tailShape) => onChange({ tailShape })}
          disabled={layer.locked}
        />
        {hasTail && (
          <ChoiceField
            label="Côté de la queue"
            value={style.tailSide}
            options={tailSides}
            onSelect={(tailSide) => onChange({ tailSide })}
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
                  value={Number(values[key].toFixed(1))}
                  onCommit={(value) => onChange({ [key]: value })}
                  disabled={layer.locked}
                />
              </div>
            ))}
          </div>
          {!layer.locked && !layer.hidden && (
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Glissez les ronds le long du contour et le losange vers le personnage.
            </p>
          )}
        </>
      )}
    </section>
  );
}
