import { useMemo } from "react";
import { duplicateLayers } from "@/lib/comic/layer-duplicates";
import {
  canGroupLayers,
  groupLayers,
  selectedLayerGroups,
  ungroupLayers,
} from "@/lib/comic/layer-groups";
import {
  canMoveEntry,
  flattenLayers,
  mapLayers,
  moveLayerEntry,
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
import { useLayerSelection } from "./use-layer-selection";

type ChangePage = (update: (page: ComicPage) => ComicPage) => void;

export function useComicLayers(page: ComicPage, changePage: ChangePage) {
  const layers = useMemo(() => flattenLayers(page.layers), [page.layers]);
  const selection = useLayerSelection(page, layers);
  const { selectedLayers, selectedIds, selectLayer, selectLayers } = selection;
  const selectedGroups = selectedLayerGroups(page.layers, selectedIds);
  const canEditSelection =
    selectedLayers.length > 0 && selectedLayers.every((layer) => !layer.locked);
  const canGroup = canGroupLayers(page.layers, selectedLayers);

  function changeStack(update: (entries: LayerEntry[]) => LayerEntry[]) {
    changePage((current) => {
      const next = update(current.layers);
      return next === current.layers ? current : { ...current, layers: next };
    });
  }

  function editLayers(ids: ReadonlySet<string>, update: (layer: Layer) => Layer | null) {
    if (!ids.size) return;
    changeStack((entries) => {
      const targets = flattenLayers(entries).filter((layer) => ids.has(layer.id));
      if (targets.length !== ids.size || targets.some((layer) => layer.locked)) return entries;
      return mapLayers(entries, (layer) => (ids.has(layer.id) ? update(layer) : layer));
    });
  }

  function updateLayers(edits: LayerEdit[]) {
    const patches = new Map(edits.map(({ id, patch }) => [id, patch]));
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

  function setLayersLocked(ids: ReadonlySet<string>, locked: boolean) {
    changeStack((entries) =>
      mapLayers(entries, (layer) =>
        ids.has(layer.id) && layer.locked !== locked ? { ...layer, locked } : layer,
      ),
    );
  }

  function setGroupLocked(id: string, locked: boolean) {
    changeStack((entries) =>
      updateGroup(entries, id, (group) => (group.locked === locked ? group : { ...group, locked })),
    );
  }

  function appendLayers(added: Layer[]) {
    if (!added.length) return;
    changeStack((entries) => [...entries, ...added]);
    selectLayer(added.at(-1)?.id ?? null);
  }

  function duplicate(sources: Layer[], groups: LayerGroup[] = []) {
    if (!sources.length || sources.some((source) => source.locked)) return;
    const layerIds = new Map(sources.map(({ id }) => [id, crypto.randomUUID()]));
    const groupIds = new Map(groups.map(({ id }) => [id, crypto.randomUUID()]));
    changeStack((entries) => duplicateLayers(entries, layerIds, groupIds));
    const groupId = selection.group ? groupIds.get(selection.group.id) : undefined;
    selectLayers([...layerIds.values()], groupId ?? null);
  }

  function duplicateLayer(id: string) {
    const source = layers.find((layer) => layer.id === id);
    if (source) duplicate([source]);
  }

  function duplicateSelection() {
    duplicate(selectedLayers, selection.layer ? [] : selectedGroups);
  }

  function removeLayers(ids: ReadonlySet<string>) {
    editLayers(ids, () => null);
  }

  function moveLayer(id: string, target: MoveTarget, groupId?: string) {
    changeStack((entries) => moveLayerEntry(entries, id, target, groupId));
  }

  function groupSelection() {
    if (!canGroup) return;
    const group: Omit<LayerGroup, "layers"> = {
      kind: "group",
      id: crypto.randomUUID(),
      name: `Groupe ${page.layers.filter((entry) => entry.kind === "group").length + 1}`,
      locked: false,
    };
    changeStack((entries) => groupLayers(entries, selectedIds, group));
    selectLayers([...selectedIds], group.id);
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

  function ungroupSelection() {
    changeStack((entries) => {
      const groups = selectedLayerGroups(entries, selectedIds);
      return groups.every(canMoveEntry)
        ? groups.reduce((stack, group) => ungroupLayers(stack, group.id), entries)
        : entries;
    });
  }

  return {
    ...selection,
    layers,
    canEditSelection,
    canGroup,
    canUngroup: selectedGroups.length > 0 && selectedGroups.every(canMoveEntry),
    appendLayers,
    updateLayer,
    updateLayers,
    setLayersLocked,
    setGroupLocked,
    duplicateLayer,
    duplicateSelection,
    removeLayers,
    moveLayer,
    groupSelection,
    renameGroup,
    ungroup: (id: string) => changeStack((entries) => ungroupLayers(entries, id)),
    ungroupSelection,
  };
}
