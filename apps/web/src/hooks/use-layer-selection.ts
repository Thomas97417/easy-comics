import { useMemo, useState } from "react";
import type { ComicPage, Layer } from "@/lib/comic/model";
import { sampleComic, sampleLayerId } from "@/lib/comic/sample";

type Selection = { pageId: string; ids: string[]; anchorId: string | null };

function selectionFor(pageId: string, id: string | null): Selection {
  return { pageId, ids: id ? [id] : [], anchorId: id };
}

export function useLayerSelection(page: ComicPage, layers: Layer[]) {
  const [selection, setSelection] = useState(() =>
    selectionFor(sampleComic.pages[0].id, sampleLayerId),
  );
  const active = selection.pageId === page.id ? selection : null;
  const selectedLayers = useMemo(() => {
    const ids = new Set(active?.ids);
    return layers.filter((layer) => ids.has(layer.id));
  }, [active, layers]);
  const selectedIds = new Set(selectedLayers.map((layer) => layer.id));
  const entry = page.layers.find((item) => item.id === active?.anchorId);
  const group =
    entry?.kind === "group" &&
    entry.layers.length === selectedLayers.length &&
    entry.layers.every((layer) => selectedIds.has(layer.id))
      ? entry
      : undefined;

  function selectLayer(id: string | null, pageId = page.id) {
    setSelection(selectionFor(pageId, id));
  }

  function selectLayers(ids: string[], anchorId: string | null, toggle = false) {
    setSelection((previous) => {
      if (!toggle) return { pageId: page.id, ids, anchorId };
      const next = new Set(previous.pageId === page.id ? previous.ids : []);
      if (ids.every((id) => next.has(id))) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return { pageId: page.id, ids: [...next], anchorId };
    });
  }

  function selectImportedLayer(id: string) {
    setSelection((current) => (current === selection ? selectionFor(page.id, id) : current));
  }

  return {
    layer: selectedLayers.length === 1 && !group ? selectedLayers[0] : undefined,
    group,
    selectedLayers,
    selectedIds,
    selectLayer,
    selectLayers,
    selectImportedLayer,
  };
}
