import {
  layerBase,
  newText,
  type ComicPage,
  type EffectLayer,
  type FrameLayer,
  type TextLayer,
} from "../model";
import { effectBounds, soundBounds } from "@my-better-t-app/backend/agent/layout";

import {
  effectOpacity,
  type EffectPreset,
  type SoundPreset,
  type SoundStyle,
} from "@my-better-t-app/backend/graphic-presets";
export {
  motion,
  tones,
  effects,
  sounds,
  effectOpacity,
  type SoundStyle,
  type EffectStyle,
  type EffectPreset,
} from "@my-better-t-app/backend/graphic-presets";

export type SoundLayer = Extract<TextLayer, { kind: "text" }> & { sound: SoundStyle };

export function newEffect(page: ComicPage, preset: EffectPreset, frame?: FrameLayer): EffectLayer {
  return {
    ...layerBase(preset.name, effectBounds(page, frame)),
    kind: "effect",
    effect: preset.style,
    rotation: frame?.rotation ?? 0,
    opacity: effectOpacity(preset.style.pattern),
  };
}

export function soundAppearance(preset: SoundPreset, height: number) {
  return {
    font: preset.font,
    color: preset.color,
    sound: preset.sound,
    textStroke: { ...preset.textStroke, width: Math.max(1, Math.round(height * 0.03)) },
  };
}

export function newSound(page: ComicPage, preset: SoundPreset, frame?: FrameLayer, box = soundBounds(page, frame)): SoundLayer {
  return {
    ...newText(page, "text"),
    ...box,
    ...soundAppearance(preset, box.height),
    kind: "text",
    text: preset.text,
    name: preset.text.slice(0, 60),
    rotation: (frame?.rotation ?? 0) - 7,
    fontSize: Math.min(640, box.height),
  };
}
