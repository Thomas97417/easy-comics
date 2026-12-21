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
  type SoundStyle,
  type sounds,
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

export function newSound(page: ComicPage, preset: (typeof sounds)[number], frame?: FrameLayer): SoundLayer {
  const box = soundBounds(page, frame);
  return {
    ...newText(page, "text"),
    ...box,
    ...preset,
    kind: "text",
    name: preset.text,
    rotation: (frame?.rotation ?? 0) - 7,
    fontSize: Math.min(640, box.height),
    textStroke: { ...preset.textStroke, width: Math.max(1, Math.round(box.height * 0.03)) },
  };
}
