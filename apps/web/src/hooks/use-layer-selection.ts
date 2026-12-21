import { useMemo, useState } from "react";
import { canvasLayersFor, indexedSelection, type LayerIndex } from "@/lib/comic/layer-index";
import { panelFrame } from "@/lib/comic/layer-stack";
import type { ComicPage } from "@/lib/comic/model";
import { selectionFrame } from "@/lib/comic/selection-transform";

type Selection = { pageId: string; ids: string[] };

function selectionFor(pageId: string, id: string | null): Selection {
  return { pageId, ids: id ? [id] : [] };
}

export function useLayerSelection(page: ComicPage, index: LayerIndex, protectedIds: ReadonlySet<string>) {
  const [selection, setSelection] = useState(() => selectionFor(page.id, null));
  const active = selection.pageId === page.id ? selection : null;
  const { selectedEntries, selectedEntryIds } = useMemo(
    () => indexedSelection(index, new Set(active?.ids.filter((id) => !protectedIds.has(id)))),
    [index, active, protectedIds],
  );
  const selectedLayers = useMemo(
    () => index.layers.filter((layer) => selectedEntryIds.has(layer.id)),
    [index, selectedEntryIds],
  );
  const single = selectedEntries.length === 1 ? selectedEntries[0] : undefined;
  const canvasLayers = useMemo(() => canvasLayersFor(index, selectedEntryIds), [index, selectedEntryIds]);
  const collective = selectedEntries.length > 1 || (single?.kind === "group" && !single.panel);
  const bounds = useMemo(() => collective ? selectionFrame(canvasLayers) : undefined, [collective, canvasLayers]);
  const paths = selectedEntries.map(({ id }) => index.byId.get(id)!.ancestors);
  const openGroups = new Set(paths.flat());
  const parentGroup = paths[0]?.filter((group) =>
    !group.panel && !protectedIds.has(group.id) && paths.every((path) => path.includes(group)),
  ).at(-1);

  // An individually selected member opens its ancestors for clicks on siblings.
  function canvasGroupPath(id: string) {
    return index.byId.get(id)?.ancestors.filter((group) =>
      !group.panel && !openGroups.has(group) && !protectedIds.has(group.id),
    ) ?? [];
  }

  function panelOwner(id: string) {
    const parent = index.byId.get(id)?.ancestors.at(-1);
    return parent && panelFrame(parent)?.id === id ? parent.id : id;
  }

  function selectLayer(id: string | null, pageId = page.id) {
    if (id && pageId === page.id && protectedIds.has(id)) return;
    selectAfterChange(id, pageId);
  }

  // The outgoing preview can still protect a newly committed group. Resolve
  // selection against the new snapshot and its active protections above.
  function selectAfterChange(id: string | null, pageId: string) {
    setSelection(selectionFor(pageId, id));
  }

  function selectEntries(ids: string[], pageId = page.id) {
    // On a page change, protectedIds still belongs to the previous page.
    // The active selection above also filters against the destination's protection.
    setSelection({ pageId, ids: pageId === page.id ? ids.filter((id) => !protectedIds.has(id)) : ids });
  }

  function selectEntry(id: string, toggle: boolean, source: "canvas" | "tree" = "tree") {
    // Shift-click on the canvas selects complete cases, including their masks.
    const wholePanels = toggle && source === "canvas";
    if (wholePanels) id = panelOwner(id);
    if (protectedIds.has(id)) return;
    if (!toggle) {
      selectEntries([id]);
      return;
    }
    const location = index.byId.get(id);
    if (!location) return;
    setSelection((previous) => {
      const current = previous.pageId === page.id ? previous.ids.filter((id) => !protectedIds.has(id)) : [];
      const { selectedEntryIds: ids } = indexedSelection(index, new Set(wholePanels ? current.map(panelOwner) : current));
      if (ids.has(id)) {
        ids.delete(id);
        if (location.entry.kind === "group") {
          for (const { entry, ancestors } of index.locations) {
            if (ancestors.includes(location.entry)) ids.delete(entry.id);
          }
        }
        location.ancestors.forEach((ancestor) => ids.delete(ancestor.id));
      } else {
        ids.add(id);
      }
      return {
        pageId: page.id,
        ids: indexedSelection(index, ids).selectedEntries.map((entry) => entry.id),
      };
    });
  }

  function selectImportedLayer(id: string) {
    setSelection((current) => (current === selection ? selectionFor(page.id, id) : current));
  }

  return {
    layer: single && single.kind !== "group" ? selectedLayers[0] : undefined,
    group: single?.kind === "group" ? single : undefined,
    selectedEntries,
    selectedEntryIds,
    selectedLayers,
    canvasLayers,
    selectionFrame: bounds,
    canvasGroupPath,
    parentGroup,
    selectLayer,
    selectAfterChange,
    selectEntries,
    selectEntry,
    selectImportedLayer,
  };
}
