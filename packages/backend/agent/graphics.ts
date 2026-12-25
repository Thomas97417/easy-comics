import { z } from "zod";
import { effects, effectOpacity } from "../graphic-presets";
import { soundExamples, soundStyles } from "../sound-catalog";
import { shapes, validPolygon } from "../panel-shapes";

export const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const percent = z.number().min(0).max(100);
export const effectGuide = effects.map(({ name, style }) => ({
  name, effect: style, opacity: effectOpacity(style.pattern),
}));
const fraction = z.number().min(0).max(1);
export const point = z.strictObject({ x: fraction, y: fraction });
export const outline = {
  shape: z.enum(shapes.map((item) => item.id)).optional(),
  polygon: z.array(point).min(3).max(16).refine(validPolygon).optional(),
};
export const effect = z.strictObject({
  pattern: z.enum(effects.map(({ style }) => style.pattern)),
  color,
  density: percent.min(1),
  weight: percent.min(1),
  angle: z.number().min(-180).max(180),
  centerX: percent,
  centerY: percent,
});
// Validate historical plans too, but only offer visual style IDs to the model.
export const soundPreset = z.enum(Object.keys(soundStyles) as (keyof typeof soundStyles)[])
  .meta({ enum: soundExamples.map(({ id }) => id) });
export const sound = z.strictObject({
  bend: z.number().min(-60).max(60),
  taper: z.number().min(-65).max(65),
  slant: z.number().min(-40).max(40),
  depth: z.number().min(0).max(24),
  shadow: color,
});
export const textStroke = z.strictObject({ enabled: z.boolean(), color, width: z.number().min(0).max(100) });
export const verticalAlign = z.enum(["top", "center", "bottom"]);
export const graphicOptions = {
  opacity: percent.optional(),
  rotation: z.number().min(-360).max(360).optional(),
  overflow: z.boolean().optional(),
};
