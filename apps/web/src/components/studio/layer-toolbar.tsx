import {
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  FolderPlus,
  ListChecks,
  Trash2,
  Ungroup,
} from "lucide-react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { findLayerGroup } from "@/lib/comic/layer-stack";
import { LayerLockButton } from "./layer-lock-button";
import { IconButton } from "./studio-controls";

type Props = {
  editor: ComicEditor;
  canExpandGroups: boolean;
  canCollapseGroups: boolean;
  onSetGroupsExpanded: (expanded: boolean) => void;
};

const buttonSize = "size-6";

export function LayerToolbar({
  editor,
  canExpandGroups,
  canCollapseGroups,
  onSetGroupsExpanded,
}: Props) {
  const { layers, selectedLayers, group, page } = editor;
  const lockable = selectedLayers.filter((layer) => !findLayerGroup(page.layers, layer.id)?.locked);
  const inherited = !group && selectedLayers.length > 0 && !lockable.length;
  const locked =
    group?.locked ?? (selectedLayers.length > 0 && lockable.every((layer) => layer.locked));

  function toggleLock() {
    if (group) editor.setGroupLocked(group.id, !locked);
    else editor.setLayersLocked(new Set(lockable.map((layer) => layer.id)), !locked);
  }

  return (
    <div
      role="group"
      aria-label="Actions sur les calques"
      className="-mx-3.5 mb-1 flex shrink-0 items-center gap-px border-b px-2.5 pb-2 [@media(max-height:480px)]:mb-0 [@media(max-height:480px)]:pb-1"
    >
      <IconButton
        label="Sélectionner tous les calques"
        className={buttonSize}
        aria-pressed={layers.length > 0 && selectedLayers.length === layers.length}
        disabled={!layers.length}
        onClick={() =>
          editor.selectLayers(
            layers.map((layer) => layer.id),
            null,
          )
        }
      >
        <ListChecks />
      </IconButton>
      <IconButton
        label="Grouper la sélection"
        className={buttonSize}
        disabled={!editor.canGroup}
        onClick={editor.groupSelection}
      >
        <FolderPlus />
      </IconButton>
      <IconButton
        label="Dissocier les groupes sélectionnés"
        className={buttonSize}
        disabled={!editor.canUngroup}
        onClick={editor.ungroupSelection}
      >
        <Ungroup />
      </IconButton>
      <IconButton
        label="Dupliquer la sélection"
        className={buttonSize}
        disabled={!editor.canEditSelection}
        onClick={editor.duplicateSelection}
      >
        <Copy />
      </IconButton>
      <IconButton
        label="Supprimer la sélection"
        className={buttonSize}
        disabled={!editor.canEditSelection}
        onClick={() => editor.removeLayers(editor.selectedIds)}
      >
        <Trash2 />
      </IconButton>
      <LayerLockButton
        name="Sélection"
        locked={locked}
        inherited={inherited}
        disabled={!selectedLayers.length}
        onToggle={toggleLock}
      />
      <div className="ml-auto flex items-center gap-px">
        <IconButton
          label="Replier tous les groupes"
          className={buttonSize}
          disabled={!canCollapseGroups}
          onClick={() => onSetGroupsExpanded(false)}
        >
          <ChevronsDownUp />
        </IconButton>
        <IconButton
          label="Déplier tous les groupes"
          className={buttonSize}
          disabled={!canExpandGroups}
          onClick={() => onSetGroupsExpanded(true)}
        >
          <ChevronsUpDown />
        </IconButton>
      </div>
      <span className="sr-only" role="status">
        {selectedLayers.length}{" "}
        {selectedLayers.length === 1 ? "calque sélectionné" : "calques sélectionnés"}
      </span>
    </div>
  );
}
