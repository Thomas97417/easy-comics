import { layerLocations } from "./layer-stack";
import type { Comic, ComicPage } from "./model";

export type EditProtection = ReadonlyMap<string, ReadonlySet<string>>;

export const noProtection: EditProtection = new Map();

export function protectedLayers(page: ComicPage, targets: ReadonlySet<string> | undefined) {
  const protectedIds = new Set<string>();
  if (!targets?.size) return protectedIds;
  for (const { entry, ancestors } of layerLocations(page.layers)) {
    if (targets.has(entry.id)) {
      protectedIds.add(entry.id);
      for (const ancestor of ancestors) protectedIds.add(ancestor.id);
    } else if (ancestors.some(({ id }) => targets.has(id))) {
      protectedIds.add(entry.id);
    }
  }
  return protectedIds;
}

export function preservesProtectedEdits(before: Comic, after: Comic, protection: EditProtection) {
  if (before === after) return true;
  for (const [pageId, targets] of protection) {
    const previous = before.pages.find(({ id }) => id === pageId);
    const next = after.pages.find(({ id }) => id === pageId);
    if (!previous || previous === next) continue;
    if (!next || next.width !== previous.width || next.height !== previous.height) return false;
    if (!targets.size || previous.layers === next.layers) continue;

    const previousTargets = layerLocations(previous.layers).filter(({ entry }) => targets.has(entry.id));
    const nextTargets = layerLocations(next.layers).filter(({ entry }) => targets.has(entry.id));
    const byId = new Map(nextTargets.map((location, index) => [location.entry.id, { ...location, index }]));
    let lastIndex = -1;
    for (const { entry, ancestors } of previousTargets) {
      const location = byId.get(entry.id);
      if (
        !location || location.index <= lastIndex || location.entry !== entry ||
        location.ancestors.length !== ancestors.length ||
        ancestors.some(({ id, locked }, index) =>
          location.ancestors[index].id !== id || location.ancestors[index].locked !== locked,
        )
      ) return false;
      lastIndex = location.index;
    }
  }
  return true;
}
