import { useState } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { findLayerGroup } from "@/lib/comic/layer-stack";
import type { LayerActionName } from "./layer-shortcuts";

type LayerAction = { disabled: boolean; pressed?: boolean; run: () => void };
export type LayerActions = Record<LayerActionName, LayerAction>;

export function useLayerPanel(editor: ComicEditor) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const { layers, selectedLayers, selectedIds, group, page } = editor;
  const groupIds = page.layers.filter((entry) => entry.kind === "group").map(({ id }) => id);
  const lockable = selectedLayers.filter((layer) => !findLayerGroup(page.layers, layer.id)?.locked);
  const locked =
    group?.locked ?? (selectedLayers.length > 0 && lockable.every((layer) => layer.locked));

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
      disabled: !layers.length,
      pressed: layers.length > 0 && selectedLayers.length === layers.length,
      run: () =>
        editor.selectLayers(
          layers.map(({ id }) => id),
          null,
        ),
    },
    group: { disabled: !editor.canGroup, run: editor.groupSelection },
    ungroup: { disabled: !editor.canUngroup, run: editor.ungroupSelection },
    duplicate: { disabled: !editor.canEditSelection, run: editor.duplicateSelection },
    remove: { disabled: !editor.canEditSelection, run: () => editor.removeLayers(selectedIds) },
    lock: {
      disabled: !group && !lockable.length,
      pressed: locked,
      run: () => {
        if (group) editor.setGroupLocked(group.id, !locked);
        else editor.setLayersLocked(new Set(lockable.map(({ id }) => id)), !locked);
      },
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
