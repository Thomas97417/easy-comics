import type { ComicFont } from "../fonts";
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

export type EffectStyle = {
  pattern: "speed" | "focus" | "burst" | "rain" | "dots" | "fade" | "lines" | "cross";
  color: string;
  density: number;
  weight: number;
  angle: number;
  centerX: number;
  centerY: number;
};

export type SoundStyle = {
  bend: number;
  taper: number;
  slant: number;
  depth: number;
  shadow: string;
};

function effect(pattern: EffectStyle["pattern"], name: string, density: number, weight: number, angle = 0) {
  return { name, style: { pattern, color: "#201c29", density, weight, angle, centerX: 50, centerY: 50 } };
}

export const motion = [
  effect("speed", "Vitesse", 54, 60, -12),
  effect("focus", "Rayons", 66, 45),
  effect("burst", "Impact", 25, 68),
  effect("rain", "Pluie", 56, 38, -65),
];

export const tones = [
  effect("dots", "Points", 40, 50, 45),
  effect("fade", "Dégradé", 48, 76, 0),
  effect("lines", "Hachures", 54, 25, -40),
  effect("cross", "Croisillons", 35, 18, 30),
];

export const effects = [...motion, ...tones];
export type EffectPreset = (typeof effects)[number];

export function effectOpacity(pattern: EffectStyle["pattern"]) {
  return tones.some(t => t.style.pattern === pattern) ? 55 : 90;
}

function sound(
  text: string,
  font: ComicFont,
  color: string,
  outline: string,
  shadow: string,
  bend: number,
  taper: number,
  slant: number,
  depth: number,
) {
  return {
    text,
    font,
    color,
    textStroke: { enabled: true, color: outline, width: 5 },
    sound: { bend, taper, slant, depth, shadow },
  };
}

export const sounds = [
  sound("BOUM !", "bangers", "#ffda37", "#1a1328", "#f44730", 18, 8, 8, 12),
  sound("CRAC!", "anton", "#ffffff", "#17151c", "#17151c", -9, 45, 14, 8),
  sound("ZAP !", "bangers", "#78fcff", "#2f1b58", "#ae52ed", 0, -28, 22, 14),
  sound("PLOP", "lilita-one", "#ff97bf", "#491532", "#e23585", 28, 0, 0, 6),
  sound("VROUM", "anton", "#f85833", "#23161c", "#ffbb34", 0, 55, 24, 10),
  sound("Chut…", "kalam", "#343659", "#ffffff", "#b6c8ff", -16, -40, 0, 4),
];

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
