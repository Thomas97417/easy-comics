import { joinDialogue, splitDialogue } from "@/lib/comic/bubbles/double";
import { doubleLobes, lobeOrder } from "@/lib/comic/bubbles/double-geometry";
import { bubbleLayout } from "@/lib/comic/bubbles/layout";
import type { BubbleLayer, LayerUpdate } from "@/lib/comic/model";
import { ChoiceField, TextField, type TextFieldDraft } from "../inspector-fields";

type Props = {
  layer: BubbleLayer;
  draft?: TextFieldDraft;
  onChange: (patch: LayerUpdate) => void;
};

export function DoubleDialogue({ layer, draft, onChange }: Props) {
  const { box, style } = bubbleLayout(layer);
  const { vertical, reversed } = lobeOrder(doubleLobes(box, style));
  const reverse = reversed !== (vertical ? layer.flipY : layer.flipX);
  const replies = splitDialogue(layer.text, layer.dialogueBreak);
  return (
    <>
      {!layer.locked && (
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Faites glisser chaque bulle pour la déplacer et tirez sur ses ronds pour la redimensionner.
          La jonction permet de déplacer l’ensemble.
        </p>
      )}
      <ChoiceField
        label="Sens de lecture"
        value={reverse ? "reverse" : "forward"}
        options={[
          { value: "reverse", name: vertical ? "Bas puis haut" : "Droite puis gauche" },
          { value: "forward", name: vertical ? "Haut puis bas" : "Gauche puis droite" },
        ]}
        disabled={layer.locked}
        onSelect={(order) => {
          if ((order === "reverse") === reverse) return;
          const firstLobe = style.firstLobe === "left" ? "right" : "left";
          const lobes = style.lobes;
          onChange({ bubbleStyle: { ...style, firstLobe, lobes: lobes && [lobes[1], lobes[0]] } });
        }}
      />
      {replies.map((reply, index) => {
        const last = (index === 0) === reverse;
        const label = vertical ? (last ? "Bulle du bas" : "Bulle du haut") : (last ? "Bulle de droite" : "Bulle de gauche");
        const combine = (value: string) => index ? joinDialogue(replies[0], value) : joinDialogue(value, replies[1]);
        return (
          <label key={index} className="block space-y-1 text-[11px] font-medium text-muted-foreground">
            <span>{index + 1} · {label}</span>
            <TextField
              label={label}
              value={reply}
              multiline
              editable={!layer.locked}
              className="h-16 text-foreground"
              onPreview={(value) => draft?.replies.onChange(value === null ? null : combine(value))}
              onCommit={(value) => onChange(combine(value))}
            />
          </label>
        );
      })}
    </>
  );
}
