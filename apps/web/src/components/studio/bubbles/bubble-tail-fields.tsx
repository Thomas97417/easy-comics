import type { BubbleLayer } from "@/lib/comic/model";
import { bubbleTailLength, tailIsHorizontal } from "@/lib/comic/bubbles/style";
import type { BubbleStyle } from "@/lib/comic/bubbles/style";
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

const tailDimensions = [
  { key: "tailPosition", name: "Attache", label: "Position de l’attache", min: 0, max: 100 },
  { key: "tailTip", name: "Pointe", label: "Position de la pointe", min: 0, max: 100 },
  { key: "tailWidth", name: "Largeur", label: "Largeur de la base", min: 4, max: 55 },
  { key: "tailLength", name: "Longueur", label: "Longueur de la queue", min: 1, max: 50 },
] as const;

type Props = {
  layer: BubbleLayer;
  style: BubbleStyle;
  onChange: (patch: Partial<BubbleStyle>) => void;
};

export function BubbleTailFields({ layer, style, onChange }: Props) {
  const hasTail = style.tailShape !== "none";
  const depth = tailIsHorizontal(style.tailSide) ? layer.height : layer.width;
  const length = Math.max(1, Math.round((100 * bubbleTailLength(style, depth)) / depth));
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
                  value={key === "tailLength" ? length : style[key]}
                  onCommit={(value) => onChange({ [key]: value })}
                  disabled={layer.locked}
                />
              </div>
            ))}
          </div>
          {!layer.locked && !layer.hidden && (
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Glissez le losange sur la planche pour orienter la pointe.
            </p>
          )}
        </>
      )}
    </section>
  );
}
