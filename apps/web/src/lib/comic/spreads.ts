import { getImagePlacement } from "./image-placement";
import { fillFrame, newPanel, type Comic, type ComicPage } from "./model";
import { readingPosition } from "./reader";

export function rightToLeft(comic: Comic) {
  return !comic.webtoon && comic.readingDirection === "rtl";
}

export function pageSpread(comic: Comic, id: string) {
  if (comic.webtoon) return;
  const index = comic.pages.findIndex(page => page.id === id);
  if (index < 0) return;
  const { first, last } = readingPosition("spread", index, comic.pages.length, comic.firstPageAlone);
  if (first === last) return;
  const left = comic.pages[rightToLeft(comic) ? last : first];
  const right = comic.pages[rightToLeft(comic) ? first : last];
  return { left, right, width: left.width + right.width, height: Math.max(left.height, right.height) };
}

export type PageSpread = NonNullable<ReturnType<typeof pageSpread>>;

// Deux cadrages du même fichier permettent de garder des pages autonomes après séparation.
export function panoramaLayers(spread: PageSpread, source: File, image: Pick<HTMLImageElement, "naturalWidth" | "naturalHeight">) {
  const { left, right, width, height } = spread;
  const bounds = { x: 0, y: 0, width, height };
  const frame = fillFrame(newPanel(left, bounds), source);
  const placement = getImagePlacement(frame, image);
  function half(page: ComicPage, offset: number) {
    return {
      ...frame, id: crypto.randomUUID(), name: source.name, border: 0, fill: "transparent",
      width: page.width, height: page.height,
      imagePlacement: { ...placement, x: placement.x - offset },
    };
  }
  return new Map([[left.id, half(left, 0)], [right.id, half(right, left.width)]]);
}
