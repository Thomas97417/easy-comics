"use node";
import { toolDefinition } from "@tanstack/ai";
import { z } from "zod";
import { bounds, type AgentContext } from "../../agent/commands";
import { wrapLine } from "../../agent/lettering";

export const measureText = toolDefinition({
  name: "measureText",
  description: "Estime le retour à la ligne et la hauteur en pixels dans la zone de texte utile, hors marges et queue. La police réelle peut différer.",
  inputSchema: z.strictObject({
    text: z.string().min(1).max(1200),
    fontSize: z.number().min(6).max(500),
    width: bounds.shape.width,
    height: bounds.shape.height,
  }),
}).server(({ text, fontSize, width, height }) => {
  // Same wrapping and leading as the canvas, with approximate glyph widths in the worker.
  const advance = (s: string) => Array.from(s).reduce((sum, ch) =>
    sum + fontSize * (/[ il.,'!]/.test(ch) ? 0.3 : /[MW@]/.test(ch) ? 0.9 : 0.6), 0);
  const lines = text.split("\n").flatMap((line) => wrapLine(line, width, advance));
  const requiredHeight = Math.ceil(lines.length * fontSize * 1.15);
  const widest = Math.ceil(Math.max(...lines.map(advance)));
  return { approximate: true, lines: lines.length, requiredHeight, widest, fits: requiredHeight <= height && widest <= width };
});

export function layoutTool(context: AgentContext) {
  return toolDefinition({
    name: "validateLayout",
    description: "Teste les rectangles de textes et bulles proposés sur la page active. Signale les débordements et les intersections avec le lettrage visible, hors rotation. Réutilise les IDs des calques déplacés.",
    inputSchema: z.strictObject({
      boxes: z.array(z.strictObject({ id: z.string().min(1).max(100), bounds })).min(1).max(64),
    }),
  }).server(({ boxes }) => {
    const page = context.pages.find((p) => p.id === context.active);
    if (!page) return { error: "Planche indisponible." };
    const moved = new Set(boxes.map((box) => box.id));
    if (moved.size !== boxes.length) return { error: "Identifiants dupliqués." };
    const fixed = context.layers.filter((layer) =>
      !layer.hidden && !moved.has(layer.id) && (layer.kind === "text" || layer.kind === "bubble"),
    );
    const outside: string[] = [];
    const overlaps: string[][] = [];
    const all = [...boxes, ...fixed];
    for (const [index, { id, bounds: a }] of boxes.entries()) {
      if (a.x < 0 || a.y < 0 || a.x + a.width > page.width || a.y + a.height > page.height)
        outside.push(id);
      for (const { id: other, bounds: b } of all.slice(index + 1)) {
        if (overlaps.length >= 32) break;
        if (b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height)
          overlaps.push([id, other]);
      }
    }
    return { outside, overlaps };
  });
}
