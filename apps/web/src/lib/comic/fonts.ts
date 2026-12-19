import { comicFonts, type ComicFont } from "@my-better-t-app/backend/comic-fonts";
import type { TextLayer } from "./model";

export { comicFonts, type ComicFont };

export function textFont(font: ComicFont, size: number) {
  const { weight, family } = Object.hasOwn(comicFonts, font) ? comicFonts[font] : comicFonts.body;
  return `${weight} ${size}px ${family}`;
}

export function scaledFontSizes(layer: TextLayer, scale: number, min = 0) {
  const scaled = (size: number) => Math.max(min, size * scale);
  const fontSize = scaled(layer.fontSize);
  return layer.kind === "bubble" && layer.secondFontSize !== undefined
    ? { fontSize, secondFontSize: scaled(layer.secondFontSize) }
    : { fontSize };
}
