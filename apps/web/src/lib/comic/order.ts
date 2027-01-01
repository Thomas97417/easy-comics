import { arrayMove } from "@dnd-kit/sortable";
import type { ComicPage, Layer, LayerEntry } from "./model";

// Garder les contenus d’une même case ensemble avant de passer à la suivante.
export function readingOrder(stack: LayerEntry[], visible?: Set<Layer>, rtl = false): Layer[] {
  const blocks = stack.map(entry => entry.kind === "group" ? readingOrder(entry.layers, visible, rtl)
    : !visible || visible.has(entry) ? [entry] : []);
  return blocks.filter(block => block.length)
    .sort(([a], [b]) => a.y - b.y || (rtl ? b.x - a.x : a.x - b.x))
    .flat();
}

export type MoveTarget = string | -1 | 1;

export function moveById<T extends string | { id: string }>(items: T[], id: string, target: MoveTarget) {
  const indexOf = (key: string) => items.findIndex(item => (typeof item === "string" ? item : item.id) === key);
  const from = indexOf(id);
  const to = typeof target === "string" ? indexOf(target) : from + target;
  if (from < 0 || to < 0 || to >= items.length || from === to) return items;
  return arrayMove(items, from, to);
}

export function renumberPages(pages: ComicPage[]) {
  return pages.map((page, index) => {
    const name = `${page.name.startsWith("Séquence") ? "Séquence" : "Page"} ${index + 1}`;
    return /^(Page|Séquence) \d+$/.test(page.name) && page.name !== name ? { ...page, name } : page;
  });
}
