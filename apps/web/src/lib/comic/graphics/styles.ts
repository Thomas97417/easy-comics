import {
  centeredBounds,
  layerBase,
  newText,
  type ComicPage,
  type EffectLayer,
  type FrameLayer,
  type TextLayer,
} from "../model";
import { panelCenter } from "../panels/geometry";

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
  const box = frame ?? centeredBounds(page, page.width * 0.78, Math.min(page.height * 0.72, page.width * 0.8));
  const { x, y, width, height } = box;
  return {
    ...layerBase(preset.name, { x, y, width, height }),
    kind: "effect",
    effect: preset.style,
    rotation: frame?.rotation ?? 0,
    opacity: effectOpacity(preset.style.pattern),
  };
}

export function newSound(page: ComicPage, preset: (typeof sounds)[number], frame?: FrameLayer): SoundLayer {
  const box = centeredBounds(page, 430, 180);
  if (frame) {
    const center = panelCenter(frame);
    box.width = Math.min(frame.width * 0.78, frame.height * 1.65);
    box.height = box.width * 0.42;
    box.x = center.x - box.width / 2;
    box.y = center.y - box.height / 2;
  }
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
