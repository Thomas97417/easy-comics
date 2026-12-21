import type { AgentCommand } from "@my-better-t-app/backend/agent/commands";
import { groupDestination } from "@my-better-t-app/backend/agent/group-transform";
import { ungroupLayers } from "../layer-groups";
import { groupCanvasLayers, indexLayers } from "../layer-index";
import { mapLayers } from "../layer-stack";
import type { LayerEntry } from "../model";
import { panelEdits } from "../panels/transform";
import { selectionEdits, selectionFrame } from "../selection-transform";

export function modifyGroup(
  entries: LayerEntry[],
  id: string,
  command: Extract<AgentCommand, { tool: "transformGroup" | "ungroupLayers" }>,
  modifiedIds: Set<string>,
  existing: Set<string>,
) {
  const index = indexLayers(entries);
  const group = index.byId.get(id)?.entry;
  if (group?.kind !== "group" || group.panel || index.immovable.has(id))
    throw new Error("Ce groupe est indisponible ou verrouillé.");
  if (command.tool === "ungroupLayers") return ungroupLayers(entries, id);

  const members = groupCanvasLayers(index, id);
  const frame = selectionFrame(members);
  if (!frame) throw new Error("Le groupe ne comporte aucun élément visible.");
  const edits = selectionEdits(members, frame, groupDestination(frame, command));
  const patches = new Map(panelEdits(entries, edits).map(({ id, patch }) => [id, patch]));
  return mapLayers(entries, layer => {
    const patch = patches.get(layer.id);
    if (!patch) return layer;
    if (existing.has(layer.id)) modifiedIds.add(layer.id);
    return { ...layer, ...patch };
  });
}
