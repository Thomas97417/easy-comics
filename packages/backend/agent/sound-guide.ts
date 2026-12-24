import { soundExamples } from "../sound-catalog";

// Keep the gallery's sample words out of the model's context. Outline width scales with the box.
export const soundGuide = Object.fromEntries(soundExamples.map(({ id, category, label, preset }) => [
  id, {
    category, label, font: preset.font, color: preset.color,
    textStroke: { color: preset.textStroke.color }, sound: preset.sound,
  },
]));
