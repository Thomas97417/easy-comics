import { clamp, rotatedBounds, unionBounds } from "./geometry";
import { panelOwner, type LayerIndex } from "./layer-index";
import { copyLayerEntry, layoutLayers, selectedLayerEntries } from "./layer-stack";
import { transformLayerEntry } from "./layer-transform";
import type { ComicPage, LayerEntry } from "./model";

type Size = Pick<ComicPage, "width" | "height">;
export type LayerClipboard = Size & { entries: LayerEntry[] };

// Le cadre emporte sa case entière. Un enfant sélectionné seul reste indépendant.
export function entriesToCopy(index: LayerIndex, selection: LayerEntry[], protectedIds: ReadonlySet<string>) {
  const ids = new Set<string>();
  let includePanel = false;
  for (const { id } of selection) {
    const root = panelOwner(index, id);
    if (protectedIds.has(root)) return [];
    if (root !== id) includePanel = true;
    ids.add(root);
  }
  // La sélection est déjà ordonnée et sans doublons, sauf si un cadre vient
  // d’être remplacé par sa case alors qu’un de ses enfants était aussi choisi.
  return includePanel ? selectedLayerEntries(index.entries, ids) : selection;
}

export function pasteLayerEntries(clipboard: LayerClipboard, page: Size, offset: number) {
  const copies = clipboard.entries.map(copyLayerEntry);
  const boxes = layoutLayers(copies).map(rotatedBounds);
  if (!boxes.length) return copies;

  // Conserver les débords intentionnels à format égal. Sur un format plus petit,
  // adapter toute la sélection en bloc, sans tenir compte des images sous masque.
  const box = unionBounds(boxes);
  const sameSize = page.width === clipboard.width && page.height === clipboard.height;
  const scale = sameSize ? 1 : Math.min(1, page.width / box.width, page.height / box.height);
  function translation(start: number, size: number, limit: number) {
    if (sameSize && (start < 0 || start + size > limit)) return 0;
    return clamp(start + offset, 0, Math.max(0, limit - size * scale)) - start * scale;
  }
  const x = translation(box.x, box.width, page.width);
  const y = translation(box.y, box.height, page.height);
  if (scale === 1 && x === 0 && y === 0) return copies;
  return copies.map((entry) => transformLayerEntry(entry, scale, x, y));
}
