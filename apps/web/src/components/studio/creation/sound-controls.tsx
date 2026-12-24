import { useId, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import type { ComicFont } from "@/lib/comic/fonts";
import type { SoundCategory } from "@/lib/comic/graphics/sound-catalog";
import { soundAppearance, type SoundLayer, type SoundStyle } from "@/lib/comic/graphics/styles";
import { FontField } from "../font-field";
import { ColorField } from "../inspector-fields";
import { Control } from "./designer-controls";
import { SoundPresets } from "./sound-presets";

export function SoundControls({
  layer,
  change,
  edit,
  defaultCategory,
  onPreviewFont,
}: {
  layer: SoundLayer;
  change: (layer: SoundLayer) => void;
  edit: boolean;
  defaultCategory: SoundCategory;
  onPreviewFont: (font: ComicFont | null) => void;
}) {
  const { sound, text } = layer;
  const textId = useId();
  const [keepText, setKeepText] = useState(edit && !!text.trim());
  const stroke = layer.textStroke ?? { enabled: true, width: 4, color: "#17131d" };
  function update(patch: Partial<SoundStyle>) {
    change({ ...layer, sound: { ...sound, ...patch } });
  }
  return (
    <>
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1.5">
        <label htmlFor={textId} className="font-semibold">Votre son</label>
        <Input
          id={textId}
          className="col-span-2 row-start-2 h-10 rounded-lg text-base font-semibold"
          value={text}
          maxLength={120}
          onChange={(event) => {
            setKeepText(!!event.target.value.trim());
            change({ ...layer, text: event.target.value });
          }}
        />
        <label className="flex cursor-pointer items-center gap-2 font-medium">
          <Checkbox checked={keepText} disabled={!text.trim()} onCheckedChange={setKeepText} />
          Garder mon texte
        </label>
      </div>
      <SoundPresets
        layer={layer}
        defaultCategory={defaultCategory}
        select={(preset) =>
          change({
            ...layer,
            ...soundAppearance(preset, layer.height),
            text: keepText ? text : preset.text,
          })
        }
      />
      <div className="grid grid-cols-3 gap-2">
        <label className="space-y-1">
          Texte
          <ColorField label="Couleur du son" value={layer.color} onCommit={(color) => change({ ...layer, color })} />
        </label>
        <label className="space-y-1">
          Contour
          <ColorField
            label="Couleur du contour"
            value={stroke.color}
            onCommit={(color) => change({ ...layer, textStroke: { ...stroke, color } })}
          />
        </label>
        <label className="space-y-1">
          Ombre
          <ColorField label="Couleur de l’ombre" value={sound.shadow} onCommit={(shadow) => update({ shadow })} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Control label="Courbure" min={-60} max={60} value={sound.bend} set={(bend) => update({ bend })} />
        <Control label="Relief" max={24} value={sound.depth} set={(depth) => update({ depth })} />
      </div>
      <details>
        <summary className="cursor-pointer font-semibold">Police et déformation</summary>
        <div className="mt-3 grid grid-cols-2 gap-4">
          <FontField
            value={layer.font}
            onPreview={onPreviewFont}
            onSelect={(font) => change({ ...layer, font })}
          />
          <Control
            label="Épaisseur"
            max={Math.max(20, stroke.width)}
            unit=" px"
            value={stroke.width}
            set={(width) => change({ ...layer, textStroke: { ...stroke, width, enabled: width > 0 } })}
          />
          <Control label="Perspective" min={-65} max={65} value={sound.taper} set={(taper) => update({ taper })} />
          <Control label="Inclinaison" min={-40} max={40} value={sound.slant} set={(slant) => update({ slant })} />
        </div>
      </details>
    </>
  );
}
