import { joinDialogue, splitDialogue } from "@/lib/comic/bubbles/double";
import type { BubbleLayer, LayerUpdate } from "@/lib/comic/model";
import { ChoiceField, TextField, type TextFieldDraft } from "../inspector-fields";

type Props = {
  layer: BubbleLayer;
  draft?: TextFieldDraft;
  onChange: (patch: LayerUpdate) => void;
};

const directions = [
  { value: "right", name: "Droite puis gauche" },
  { value: "left", name: "Gauche puis droite" },
] as const;

export function DoubleDialogue({ layer, draft, onChange }: Props) {
  const firstLobe = layer.bubbleStyle?.firstLobe ?? "right";
  const replies = splitDialogue(layer.text, layer.dialogueBreak);
  return (
    <>
      <ChoiceField
        label="Sens de lecture"
        value={firstLobe}
        options={directions}
        disabled={layer.locked}
        onSelect={(side) => {
          if (layer.bubbleStyle && side !== firstLobe) onChange({ bubbleStyle: { ...layer.bubbleStyle, firstLobe: side } });
        }}
      />
      {replies.map((reply, index) => {
        const right = (index === 0) === (firstLobe === "right");
        const label = right ? "Bulle de droite" : "Bulle de gauche";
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
