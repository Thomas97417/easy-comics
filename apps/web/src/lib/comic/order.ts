import { arrayMove } from "@dnd-kit/sortable";
import type { ComicPage } from "./model";

export type MoveTarget = string | -1 | 1;

export function moveById<T extends { id: string }>(items: T[], id: string, target: MoveTarget) {
  const from = items.findIndex((item) => item.id === id);
  const to =
    typeof target === "string" ? items.findIndex((item) => item.id === target) : from + target;
  if (from < 0 || to < 0 || to >= items.length || from === to) return items;
  return arrayMove(items, from, to);
}

export function renumberPages(pages: ComicPage[]) {
  return pages.map((page, index) => {
    const name = `${page.name.startsWith("Séquence") ? "Séquence" : "Page"} ${index + 1}`;
    return /^(Page|Séquence) \d+$/.test(page.name) && page.name !== name ? { ...page, name } : page;
  });
}
