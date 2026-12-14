import { useState } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { layerLocations } from "@/lib/comic/layer-stack";
import type { LayerActionName } from "./layer-shortcuts";

type LayerAction = { disabled: boolean; pressed?: boolean; run: () => void };
export type LayerActions = Record<LayerActionName, LayerAction>;

export function useLayerPanel(editor: ComicEditor) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const { selectedEntries, selectedEntryIds, page, protectedLayerIds } = editor;
  const locations = layerLocations(page.layers);
  const selectable = locations.filter(({ entry, ancestors }) =>
    !protectedLayerIds.has(entry.id) && ancestors.every(({ id }) => protectedLayerIds.has(id)),
  ).map(({ entry }) => entry.id);
  const groupIds = locations.flatMap(({ entry }) => (entry.kind === "group" ? [entry.id] : []));
  const selectionIds = new Set(selectedEntries.map(({ id }) => id));
  const lockable = locations.filter(
    ({ entry, ancestors }) =>
      selectionIds.has(entry.id) && !ancestors.some((ancestor) => ancestor.locked),
  );
  const locked = selectedEntries.length > 0 && lockable.every(({ entry }) => entry.locked);

  function toggleGroup(id: string) {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function setGroupsExpanded(expanded: boolean) {
    setCollapsed((previous) => {
      const next = new Set(previous);
      for (const id of groupIds) {
        if (expanded) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  const actions: LayerActions = {
    selectAll: {
      disabled: !selectable.length,
      pressed: selectable.length > 0 && selectable.every((id) => selectedEntryIds.has(id)),
      run: () => editor.selectEntries(selectable),
    },
    group: { disabled: !editor.canGroup, run: editor.groupSelection },
    ungroup: { disabled: !editor.canUngroup, run: editor.ungroupSelection },
    duplicate: { disabled: !editor.canEditSelection, run: editor.duplicateSelection },
    remove: { disabled: !editor.canEditSelection, run: editor.removeSelection },
    lock: {
      disabled: !lockable.length,
      pressed: locked,
      run: () => editor.setEntriesLocked(new Set(lockable.map(({ entry }) => entry.id)), !locked),
    },
    collapse: {
      disabled: !groupIds.some((id) => !collapsed.has(id)),
      run: () => setGroupsExpanded(false),
    },
    expand: {
      disabled: !groupIds.some((id) => collapsed.has(id)),
      run: () => setGroupsExpanded(true),
    },
  };

  return { actions, collapsed, toggleGroup };
}

export type LayerPanel = ReturnType<typeof useLayerPanel>;
