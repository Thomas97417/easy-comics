import { clamp } from "./geometry";

export const adjustmentRanges = {
  brightness: { label: "Luminosité", min: -100, max: 100, initial: 0, unit: "%" },
  contrast: { label: "Contraste", min: -100, max: 100, initial: 0, unit: "%" },
  saturation: { label: "Saturation", min: -100, max: 100, initial: 0, unit: "%" },
  hue: { label: "Teinte", min: -180, max: 180, initial: 0, unit: "°" },
  blur: { label: "Flou", min: 0, max: 24, initial: 0, unit: "px" },
  black: { label: "Point noir", min: 0, max: 254, initial: 0, unit: "" },
  white: { label: "Point blanc", min: 1, max: 255, initial: 255, unit: "" },
};

export type Adjustment = keyof typeof adjustmentRanges;
export type ImageAdjustments = Partial<Record<Adjustment, number>> & { grayscale?: boolean };

export function normalizeAdjustments(input?: ImageAdjustments) {
  if (!input) return;
  const settings: ImageAdjustments = {};
  for (const key of Object.keys(adjustmentRanges) as Adjustment[]) {
    const value = input[key];
    if (value === undefined || !Number.isFinite(value)) continue;
    const { min, max, initial } = adjustmentRanges[key];
    const lower = key === "white" ? (settings.black ?? 0) + 1 : min;
    const adjusted = clamp(Math.round(value), lower, max);
    if (adjusted !== initial) settings[key] = adjusted;
  }
  if (input.grayscale === true) settings.grayscale = true;
  return Object.keys(settings).length ? settings : undefined;
}

export function imageFilter(input?: ImageAdjustments, scale = 1) {
  const values = normalizeAdjustments(input);
  if (!values) return "none";
  const { black = 0, white = 255, brightness, contrast, saturation, hue, blur, grayscale } = values;
  const filters = [];
  if (black || white !== 255) {
    // Ramener [noir, blanc] à [0, 255] avec un contraste centré sur 50 %.
    filters.push(`brightness(${255 / (black + white)}) contrast(${(black + white) / (white - black)})`);
  }
  if (brightness) filters.push(`brightness(${100 + brightness}%)`);
  if (contrast) filters.push(`contrast(${100 + contrast}%)`);
  if (saturation) filters.push(`saturate(${100 + saturation}%)`);
  if (hue) filters.push(`hue-rotate(${hue}deg)`);
  if (grayscale) filters.push("grayscale(100%)");
  if (blur) filters.push(`blur(${blur * scale}px)`);
  return filters.join(" ");
}
