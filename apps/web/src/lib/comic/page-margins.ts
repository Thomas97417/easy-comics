import { clamp } from "./geometry";
import type { ComicPage } from "./model";

export function maximumPageMargin({ width, height }: Pick<ComicPage, "width" | "height">) {
  return Math.max(0, Math.floor((Math.min(width, height) - 1) / 2));
}

export function pageMargin(page: Pick<ComicPage, "width" | "height" | "margin">) {
  const { margin = 0 } = page;
  return Number.isFinite(margin) ? clamp(Math.round(margin), 0, maximumPageMargin(page)) : 0;
}
