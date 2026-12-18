import { Input } from "@/components/ui/input";
import { comicFonts, textFont, type ComicFont } from "@/lib/comic/fonts";
import type { SoundLayer, SoundStyle } from "@/lib/comic/graphics/styles";
import { ChoiceField, ColorField } from "../inspector-fields";
import { Control } from "./designer-controls";
import { SoundPresets } from "./graphic-presets";

const fonts = (Object.keys(comicFonts) as ComicFont[]).map((value) => ({
  value,
  name: comicFonts[value].name,
  style: { font: textFont(value, 14) },
}));

export function SoundControls({
  layer,
  change,
  custom,
  onText,
}: {
  layer: SoundLayer;
  change: (layer: SoundLayer) => void;
  custom: boolean;
  onText: () => void;
}) {
  const { sound, text } = layer;
  const stroke = layer.textStroke ?? { enabled: true, width: 4, color: "#17131d" };
  function update(patch: Partial<SoundStyle>) {
    change({ ...layer, sound: { ...sound, ...patch } });
  }
  return (
    <>
      <label className="block space-y-1.5 font-semibold">
        <span>Votre son</span>
        <Input
          aria-label="Votre son"
          className="h-10 rounded-lg text-base"
          value={text}
          maxLength={120}
          onChange={(event) => {
            onText();
            change({ ...layer, text: event.target.value });
          }}
        />
      </label>
      <SoundPresets
        select={(preset) =>
          change({
            ...layer,
            ...preset,
            text: custom && text.trim() ? text : preset.text,
            textStroke: { ...preset.textStroke, width: Math.max(1, Math.round(layer.height * 0.03)) },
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
          <ChoiceField
            label="Police"
            value={layer.font}
            options={fonts}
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
