import type { SoundPreset } from "@my-better-t-app/backend/graphic-presets";
import type { SoundLayer } from "./styles";

export { defaultSoundCategory, soundCategories, soundGroups, type SoundCategory } from "@my-better-t-app/backend/sound-catalog";

export function matchesSoundPreset(layer: SoundLayer, preset: SoundPreset) {
  const { sound, textStroke } = layer;
  return layer.font === preset.font && layer.color === preset.color &&
    textStroke?.enabled === true && textStroke.color === preset.textStroke.color &&
    sound.shadow === preset.sound.shadow && sound.depth === preset.sound.depth &&
    sound.bend === preset.sound.bend && sound.slant === preset.sound.slant && sound.taper === preset.sound.taper;
}
