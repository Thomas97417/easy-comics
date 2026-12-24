import type { ComicFont } from "./comic-fonts";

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
  return tones.some((t) => t.style.pattern === pattern) ? 55 : 90;
}

export function sound(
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

export type SoundPreset = ReturnType<typeof sound>;

export const soundPresets = {
  boum: sound("BOUM !", "bangers", "#ffda37", "#1a1328", "#f44730", 18, 8, 8, 12),
  crac: sound("CRAC!", "anton", "#ffffff", "#17151c", "#17151c", -9, 45, 14, 8),
  zap: sound("ZAP !", "bangers", "#78fcff", "#2f1b58", "#ae52ed", 0, -28, 22, 14),
  plop: sound("PLOP", "lilita-one", "#ff97bf", "#491532", "#e23585", 28, 0, 0, 6),
  vroum: sound("VROUM", "anton", "#f85833", "#23161c", "#ffbb34", 0, 55, 24, 10),
  chut: sound("Chut…", "kalam", "#343659", "#ffffff", "#b6c8ff", -16, -40, 0, 4),
};
export const sounds = Object.values(soundPresets);
