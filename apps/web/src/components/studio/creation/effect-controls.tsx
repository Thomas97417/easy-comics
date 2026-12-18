import { effectOpacity, type EffectStyle } from "@/lib/comic/graphics/styles";
import type { EffectLayer } from "@/lib/comic/model";
import { ColorField } from "../inspector-fields";
import { Control } from "./designer-controls";
import { EffectPresets } from "./graphic-presets";

export function EffectControls({ layer, change }: { layer: EffectLayer; change: (layer: EffectLayer) => void }) {
  const { effect } = layer;
  function update(patch: Partial<EffectStyle>) {
    change({ ...layer, effect: { ...effect, ...patch } });
  }
  return (
    <>
      <EffectPresets
        current={effect.pattern}
        select={(preset) => {
          const defaultOpacity = effectOpacity(effect.pattern);
          change({
            ...layer,
            name: preset.name,
            effect: { ...preset.style, color: effect.color },
            opacity: layer.opacity === defaultOpacity ? effectOpacity(preset.style.pattern) : layer.opacity,
          });
        }}
      />
      <div className="grid grid-cols-2 items-center gap-x-5 gap-y-3">
        <ColorField label="Couleur de l’effet" value={effect.color} onCommit={(color) => update({ color })} />
        <Control label="Opacité" value={layer.opacity} min={1} set={(opacity) => change({ ...layer, opacity })} />
        <Control label="Densité" value={effect.density} min={1} set={(density) => update({ density })} />
        <Control label="Épaisseur" value={effect.weight} min={1} set={(weight) => update({ weight })} />
        {effect.pattern === "focus" || effect.pattern === "burst" ? (
          <>
            <Control label="Centre horizontal" value={effect.centerX} set={(centerX) => update({ centerX })} />
            <Control label="Centre vertical" value={effect.centerY} set={(centerY) => update({ centerY })} />
          </>
        ) : (
          <div className="col-span-2">
            <Control
              label="Angle"
              min={-180}
              max={180}
              unit="°"
              value={effect.angle}
              set={(angle) => update({ angle })}
            />
          </div>
        )}
      </div>
    </>
  );
}
