import { scaledFontSizes } from "./fonts";
import type { ImagePlacement, LayerEntry } from "./model";

export function transformLayerEntry(entry: LayerEntry, scale: number, x: number, y: number): LayerEntry {
  if (entry.kind === "group") return { ...entry, layers: entry.layers.map((child) => transformLayerEntry(child, scale, x, y)) };
  const rect = (box: ImagePlacement) => ({
    x: box.x * scale, y: box.y * scale, width: box.width * scale, height: box.height * scale,
  });
  const result = { ...entry, ...rect(entry), x: entry.x * scale + x, y: entry.y * scale + y, border: entry.border * scale };
  if (result.kind === "image" || result.kind === "panel") {
    result.radius *= scale;
    if (result.kind === "image" && result.imagePlacement) result.imagePlacement = rect(result.imagePlacement);
  } else if (result.kind !== "effect") {
    Object.assign(result, scaledFontSizes(result, scale));
    if (result.textStroke) result.textStroke = { ...result.textStroke, width: result.textStroke.width * scale };
  }
  return result;
}
