import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
} from "lucide-react";
import type { LayerUpdate, TextLayer } from "@/lib/comic/model";
import { DoubleDialogue } from "./bubbles/double-dialogue";
import { FontField } from "./font-field";
import { ColorField, FontSizeField, TextField, type TextFieldDraft } from "./inspector-fields";
import { useLayerNumber } from "./number-preview";
import { IconButton } from "./studio-controls";
import { TextStrokeFields } from "./text-stroke-fields";

const horizontalAlignments = [
  { value: "left", label: "Texte à gauche", Icon: AlignLeft },
  { value: "center", label: "Centrer le texte horizontalement", Icon: AlignCenter },
  { value: "right", label: "Texte à droite", Icon: AlignRight },
] as const;

const verticalAlignments = [
  { value: "top", label: "Texte en haut", Icon: AlignStartHorizontal },
  { value: "center", label: "Centrer le texte verticalement", Icon: AlignCenterHorizontal },
  { value: "bottom", label: "Texte en bas", Icon: AlignEndHorizontal },
] as const;

type Props = { layer: TextLayer; draft?: TextFieldDraft; onChange: (patch: LayerUpdate) => void };

export function TextAppearance({ layer, draft, onChange }: Props) {
  const number = useLayerNumber(layer.id, onChange);
  const verticalAlign = layer.verticalAlign ?? "center";
  const double = layer.kind === "bubble" && layer.bubbleStyle?.shape === "double";
  const independent = double && layer.secondFontSize !== undefined;
  return (
    <section className="space-y-2.5 border-b px-4 py-4">
      <h3 className="text-[13px] font-semibold">Texte</h3>
      {double ? (
        <DoubleDialogue layer={layer} draft={draft} onChange={onChange} />
      ) : (
        <TextField
          label="Contenu du texte"
          value={layer.text}
          draft={draft}
          editable={!layer.locked}
          multiline
          onCommit={(text) => onChange({ text })}
        />
      )}
      <div className={independent ? "grid grid-cols-[minmax(0,1fr)_6rem] gap-2" : "grid grid-cols-2 gap-x-2 gap-y-2.5"}>
        <div className={independent ? "min-w-0" : "col-span-2"}>
          <FontField
            value={layer.font}
            onPreview={draft?.font.onChange}
            onSelect={(font) => onChange({ font })}
            disabled={layer.locked}
          />
        </div>
        {!independent && (
          <FontSizeField
            label={layer.kind === "bubble" ? "Taille maximale du texte" : "Taille du texte"}
            value={layer.fontSize}
            {...number((fontSize) => ({ fontSize }))}
            disabled={layer.locked}
          />
        )}
        <ColorField
          label="Couleur du texte"
          value={layer.color}
          onCommit={(color) => onChange({ color })}
          disabled={layer.locked}
        />
      </div>
      <TextStrokeFields layer={layer} onChange={onChange} />
      <div className="grid grid-cols-2 gap-3">
        <div role="group" aria-label="Alignement horizontal du texte" className="space-y-1">
          <p className="text-[11px] font-medium text-muted-foreground">Horizontal</p>
          <div className="grid grid-cols-3 gap-1">
            {horizontalAlignments.map(({ Icon, label, value }) => (
              <IconButton
                key={value}
                label={label}
                className="w-full"
                aria-pressed={layer.align === value}
                onClick={() => onChange({ align: value })}
                disabled={layer.locked}
              >
                <Icon />
              </IconButton>
            ))}
          </div>
        </div>
        <div role="group" aria-label="Alignement vertical du texte" className="space-y-1">
          <p className="text-[11px] font-medium text-muted-foreground">Vertical</p>
          <div className="grid grid-cols-3 gap-1">
            {verticalAlignments.map(({ Icon, label, value }) => (
              <IconButton
                key={value}
                label={label}
                className="w-full"
                aria-pressed={verticalAlign === value}
                onClick={() => onChange({ verticalAlign: value })}
                disabled={layer.locked}
              >
                <Icon />
              </IconButton>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
