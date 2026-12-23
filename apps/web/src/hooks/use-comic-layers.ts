import { useMemo } from "react";
import { duplicateEntries } from "@/lib/comic/layer-duplicates";
import { groupLayers, ungroupLayers } from "@/lib/comic/layer-groups";
import { indexLayers } from "@/lib/comic/layer-index";
import { dropLayerEntry, moveLayerEntry } from "@/lib/comic/layer-move";
import type { LayerDestination } from "@/lib/comic/layer-move";
import {
  flattenLayers,
  layerLocation,
  layerLocations,
  mapLayers,
  panelFrame,
  movableLayerLocations,
  removeLayerEntries,
  setEntriesLocked,
  updateGroup,
} from "@/lib/comic/layer-stack";
import type {
  ComicPage,
  Layer,
  LayerEdit,
  LayerEntry,
  LayerGroup,
  LayerUpdate,
} from "@/lib/comic/model";
import type { MoveTarget } from "@/lib/comic/order";
import { panelEdits } from "@/lib/comic/panels/transform";
import { panelActions } from "./panel-actions";
import { useLayerSelection } from "./use-layer-selection";

type ChangePage = (update: (page: ComicPage) => ComicPage) => void;

export function useComicLayers(page: ComicPage, changePage: ChangePage, protectedIds: ReadonlySet<string>) {
  const layerIndex = useMemo(() => indexLayers(page.layers), [page.layers]);
  const selection = useLayerSelection(page, layerIndex, protectedIds);
  const { selectedEntries, selectLayer, selectEntries } = selection;
  const { selectionIds, groupIds, canEditSelection, canUngroup } = useMemo(() => {
    const groups = selectedEntries.filter((entry) => entry.kind === "group");
    const movable = (entry: LayerEntry) => !layerIndex.immovable.has(entry.id);
    return {
      selectionIds: new Set(selectedEntries.map(({ id }) => id)),
      groupIds: new Set(groups.map(({ id }) => id)),
      canEditSelection: selectedEntries.length > 0 && selectedEntries.every(movable),
      canUngroup: groups.length > 0 && groups.every(movable),
    };
  }, [selectedEntries, layerIndex]);
  const canGroup = selectedEntries.length >= 2 && canEditSelection && selectedEntries.every(({id}) =>
    panelFrame(layerIndex.byId.get(id)?.ancestors.at(-1))?.id !== id);
  const canTransformSelection = canEditSelection && selection.canvasLayers.every(({ id }) => {
    const parent = layerIndex.byId.get(id)?.ancestors.at(-1);
    return !parent || panelFrame(parent)?.id !== id ||
      (!layerIndex.immovable.has(parent.id) && !protectedIds.has(parent.id));
  });
  function changeStack(update: (entries: LayerEntry[]) => LayerEntry[]) {
    changePage((current) => {
      const next = update(current.layers);
      return next === current.layers ? current : { ...current, layers: next };
    });
  }

  function editLayers(ids: ReadonlySet<string>, update: (layer: Layer) => Layer) {
    if (!ids.size) return;
    changeStack((entries) => {
      const layers = entries === layerIndex.entries ? layerIndex.layers : flattenLayers(entries);
      const targets = layers.filter((layer) => ids.has(layer.id));
      if (targets.length !== ids.size || targets.some((layer) => layer.locked)) return entries;
      return mapLayers(entries, (layer) => (ids.has(layer.id) ? update(layer) : layer));
    });
  }

  function updateLayers(edits: LayerEdit[]) {
    const patches = new Map(panelEdits(page.layers, edits).map(({ id, patch }) => [id, patch]));
    editLayers(new Set(patches.keys()), (layer) => {
      const patch = patches.get(layer.id);
      if (
        !patch ||
        Object.entries(patch).every(([key, value]) => layer[key as keyof Layer] === value)
      ) {
        return layer;
      }
      return { ...layer, ...patch };
    });
  }

  function updateLayer(id: string, patch: LayerUpdate) {
    updateLayers([{ id, patch }]);
  }

  function appendLayers(added: LayerEntry[], select: "last" | "all" = "last") {
    if (!added.length) return;
    changeStack((entries) => [...entries, ...added]);
    if (select === "all") selectEntries(added.map(({ id }) => id));
    else selectLayer(added.at(-1)!.id);
  }

  function duplicate(ids: ReadonlySet<string>) {
    const sources = movableLayerLocations(page.layers, ids);
    if (!sources.length) return;
    const copyIds = new Map(
      layerLocations(sources.map(({ entry }) => entry)).map(({ entry }) => [
        entry.id,
        crypto.randomUUID(),
      ]),
    );
    changeStack((entries) => duplicateEntries(entries, ids, copyIds));
    selectEntries(sources.map(({ entry }) => copyIds.get(entry.id)!));
  }

  function removeEntries(ids: ReadonlySet<string>) {
    changeStack((entries) =>
      movableLayerLocations(entries, ids).length ? removeLayerEntries(entries, ids, true) : entries,
    );
  }

  function moveLayerOut(id: string) {
    changeStack((entries) => {
      const source = layerLocation(entries, id);
      const parent = source?.ancestors.at(-1);
      if (!parent || !source) return entries;
      return dropLayerEntry(entries, id, {
        parentId: source.ancestors.at(-2)?.id ?? null,
        sibling: { id: parent.id, side: parent.panel ? "above" : "below" },
      }, layerIndex);
    });
  }

  function groupSelection() {
    if (!canGroup) return;
    const group: Omit<LayerGroup, "layers"> = {
      kind: "group",
      id: crypto.randomUUID(),
      name: `Groupe ${layerIndex.groupIds.length + 1}`,
      locked: false,
    };
    changeStack((entries) => groupLayers(entries, selectionIds, group));
    selectEntries([group.id]);
  }

  function renameGroup(id: string, value: string) {
    const name = value.trim();
    if (!name) return;
    changeStack((entries) =>
      updateGroup(entries, id, (group) =>
        group.locked || group.name === name ? group : { ...group, name },
      ),
    );
  }

  function ungroup(ids: ReadonlySet<string>) {
    if (!movableLayerLocations(page.layers, ids).length) return;
    changeStack((entries) => {
      const groups = movableLayerLocations(entries, ids);
      return groups.reduce((stack, { entry }) => ungroupLayers(stack, entry.id), entries);
    });
    selectEntries(
      selectedEntries.flatMap((entry) =>
        entry.kind === "group" && ids.has(entry.id) ? entry.layers.map(({ id }) => id) : [entry.id],
      ),
    );
  }

  return {
    ...selection,
    ...panelActions(page, layerIndex, selection, protectedIds, canEditSelection, changeStack),
    layers: layerIndex.layers,
    layerIndex,
    canEditSelection,
    canTransformSelection,
    canGroup,
    canUngroup,
    appendLayers,
    updateLayer,
    updateLayers,
    setEntriesLocked: (ids: ReadonlySet<string>, locked: boolean) =>
      changeStack((entries) => setEntriesLocked(entries, ids, locked)),
    duplicateLayer: (id: string) => duplicate(new Set([id])),
    duplicateSelection: () => duplicate(selectionIds),
    removeLayer: (id: string) => removeEntries(new Set([id])),
    removeSelection: () => removeEntries(selectionIds),
    moveLayer: (id: string, target: MoveTarget) =>
      changeStack((entries) => protectedIds.has(id) ? entries : moveLayerEntry(entries, id, target)),
    dropLayer: (id: string, destination: LayerDestination) =>
      changeStack((entries) => protectedIds.has(id) ? entries : dropLayerEntry(entries, id, destination, layerIndex)),
    moveLayerOut,
    groupSelection,
    renameGroup,
    ungroup: (id: string) => ungroup(new Set([id])),
    ungroupSelection: () => ungroup(groupIds),
  };
}
