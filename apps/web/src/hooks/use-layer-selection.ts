import { useMemo, useState } from "react";
import { layerLocation, layerLocations, selectedLayerEntries } from "@/lib/comic/layer-stack";
import type { ComicPage, Layer } from "@/lib/comic/model";
import { sampleComic, sampleLayerId } from "@/lib/comic/sample";

type Selection = { pageId: string; ids: string[] };

function selectionFor(pageId: string, id: string | null): Selection {
  return { pageId, ids: id ? [id] : [] };
}

export function useLayerSelection(page: ComicPage, layers: Layer[]) {
  const [selection, setSelection] = useState(() =>
    selectionFor(sampleComic.pages[0].id, sampleLayerId),
  );
  const active = selection.pageId === page.id ? selection : null;
  const selectedEntries = useMemo(
    () => selectedLayerEntries(page.layers, new Set(active?.ids)),
    [page.layers, active],
  );
  const selectedEntryIds = useMemo(
    () => new Set(layerLocations(selectedEntries).map(({ entry }) => entry.id)),
    [selectedEntries],
  );
  const selectedLayers = useMemo(
    () => layers.filter((layer) => selectedEntryIds.has(layer.id)),
    [layers, selectedEntryIds],
  );
  const single = selectedEntries.length === 1 ? selectedEntries[0] : undefined;

  function selectLayer(id: string | null, pageId = page.id) {
    setSelection(selectionFor(pageId, id));
  }

  function selectEntries(ids: string[]) {
    setSelection({ pageId: page.id, ids });
  }

  function selectEntry(id: string, toggle: boolean) {
    if (!toggle) {
      selectEntries([id]);
      return;
    }
    const location = layerLocation(page.layers, id);
    if (!location) return;
    setSelection((previous) => {
      const current = previous.pageId === page.id ? previous.ids : [];
      const roots = selectedLayerEntries(page.layers, new Set(current));
      const ids = new Set(layerLocations(roots).map(({ entry }) => entry.id));
      if (ids.has(id)) {
        layerLocations([location.entry]).forEach(({ entry }) => ids.delete(entry.id));
        location.ancestors.forEach((ancestor) => ids.delete(ancestor.id));
      } else {
        ids.add(id);
      }
      return {
        pageId: page.id,
        ids: selectedLayerEntries(page.layers, ids).map((entry) => entry.id),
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
    selectLayer,
    selectEntries,
    selectEntry,
    selectImportedLayer,
  };
}
