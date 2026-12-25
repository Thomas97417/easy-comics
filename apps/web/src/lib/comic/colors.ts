import { flattenLayers } from "./layer-stack";
import type { ComicPage } from "./model";

export function hexColor(value: unknown) {
  if (typeof value !== "string") return;
  const hex = value.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(hex)) return "#" + hex;
  if (/^[0-9a-f]{3}$/.test(hex)) return "#" + [...hex].map(c => c + c).join("");
}

export function uniqueColors(colors: unknown[]) {
  return [...new Set(colors.map(hexColor).filter(color => color !== undefined))];
}

export const colorPalettes = [
  { name: "Comics", colors: [
    "#191820", "#3b3848", "#817e90", "#c5bfca", "#fff3de", "#ffffff", "#ffcb3d", "#ff792c",
    "#ed3545", "#9d204d", "#f477ba", "#974fe4", "#293893", "#2288eb", "#0ca9a2", "#58ae52",
  ] },
  { name: "Manga", colors: [
    "#000000", "#171717", "#282828", "#393939", "#4a4a4a", "#5b5b5b", "#6c6c6c", "#7d7d7d",
    "#8e8e8e", "#9f9f9f", "#b0b0b0", "#c1c1c1", "#d2d2d2", "#e3e3e3", "#f4f4f4", "#ffffff",
  ] },
  { name: "Pastels", colors: [
    "#ffe8d9", "#ffc4af", "#ffacb7", "#f9c5e0", "#e4c4ef", "#c8bbf4", "#bbd2f6", "#b8e4ed",
    "#98dfd1", "#b9e8bc", "#d6eb9c", "#ffeb94", "#ffe4b2", "#debcb1", "#b99cab", "#736786",
  ] },
  { name: "Nuit", colors: [
    "#090f22", "#172343", "#273973", "#3c56ad", "#468ad8", "#67d6fe", "#b4f8fc", "#e5fffa",
    "#221635", "#462461", "#763ca7", "#a674fa", "#ff72dc", "#ff416d", "#ff8152", "#ffcf76",
  ] },
];

export function pageColors(page: ComicPage) {
  const colors = [page.background];
  for (const layer of flattenLayers(page.layers)) {
    if (layer.hidden) continue;
    colors.push(layer.fill);
    if (layer.border) colors.push(layer.borderColor);
    if (layer.kind === "effect") colors.push(layer.effect.color);
    if ("text" in layer) {
      colors.push(layer.color);
      if (layer.textStroke?.enabled) colors.push(layer.textStroke.color);
      if (layer.kind === "text" && layer.sound) colors.push(layer.sound.shadow);
    }
  }
  return uniqueColors(colors);
}

export function sampleColor(canvas: HTMLCanvasElement, clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const x = Math.floor((clientX - rect.left) * canvas.width / rect.width);
  const y = Math.floor((clientY - rect.top) * canvas.height / rect.height);
  if (x < 0 || x >= canvas.width || y < 0 || y >= canvas.height) return;
  const data = canvas.getContext("2d")?.getImageData(x, y, 1, 1).data;
  if (!data || !data[3]) return;
  return { x, y, color: "#" + [data[0], data[1], data[2]].map(n => n.toString(16).padStart(2, "0")).join("") };
}
