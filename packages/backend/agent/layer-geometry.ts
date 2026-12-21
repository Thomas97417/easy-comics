import { rotatedBounds, selectionFrame, transformGeometry, type Geometry } from "../geometry";
import { cropPiece, pieceIndexes } from "../panel-pieces";
import type { AgentCommand } from "./commands";
import { cutGroupId, cutParts, newFrameIds, type PanelCut } from "./cuts";
import { groupDestination } from "./group-transform";
import type { Target } from "./layer-validation";
import { ensure } from "./plan-issue";

type Insert = (id: string, kind: Target["kind"], size: Geometry) => Target;

export function simulateCut(targets: Map<string, Target>, c: PanelCut, frame: Target, insert: Insert) {
  const parts = cutParts(frame, c);
  ensure(parts.length > 1, "Vérifiez les traits, leurs intersections et les identifiants. Prévoyez un nouvel identifiant par case supplémentaire.");
  const pieces = parts.map(points => ({ ...frame, ...cropPiece(frame, points) }));
  const mask = frame.parent && targets.get(frame.parent)?.frameId === c.id ? frame.parent : undefined;
  const parent = mask ? targets.get(mask)!.parent : frame.parent;
  const group = cutGroupId(c);
  if (group) insert(group, "group", frame).parent = parent;
  const ids = [c.id, ...newFrameIds(c)];
  const masks = ids.map((id, i) => {
    const piece = pieces[i];
    const t = i ? insert(id, frame.kind, piece) : frame;
    Object.assign(t, piece);
    if (i && t.kind === "image") t.copied = true;
    if (!mask) {
      t.parent = group ?? parent;
      return;
    }
    const key = i ? ":" + id : mask;
    const folder = i ? insert(key, "group", piece) : targets.get(key)!;
    folder.frameId = id;
    folder.parent = group ?? parent;
    t.parent = key;
    return key;
  });
  if (mask) {
    const children = new Map<string, [string, Target][]>();
    for (const [id, t] of targets) {
      if (!t.parent || t === frame) continue;
      if (!children.has(t.parent)) children.set(t.parent, []);
      children.get(t.parent)!.push([id, t]);
    }
    function copy(id: string, layer: Target, parent: string, index: number) {
      const key = ":cut:" + ids[index] + ":" + id;
      const target = insert(key, layer.kind, layer);
      Object.assign(target, layer, { parent });
      for (const [childId, child] of children.get(id) ?? []) copy(childId, child, key, index);
    }
    const boxes = pieces.map(rotatedBounds);
    for (const [id, layer] of children.get(mask) ?? []) {
      const indexes = layer.kind === "group" ? pieces.map((_, i) => i) : pieceIndexes(boxes, layer);
      // The first piece containing this child keeps the original ID, even if it is on the right.
      layer.parent = masks[indexes[0]];
      for (const index of indexes.slice(1)) copy(id, layer, masks[index]!, index);
    }
  }
  ensure([...targets.values()].filter(t => t.pageId === frame.pageId).length <= 600,
    "Trop de calques après cette découpe.");
}

export function changeGroup(
  targets: Map<string, Target>, group: Target, members: Target[],
  command: Extract<AgentCommand, { tool: "transformGroup" | "ungroupLayers" }>,
) {
  if (command.tool === "ungroupLayers") {
    for (const t of members) if (t.parent === command.id) t.parent = group.parent;
    targets.delete(command.id);
    return;
  }
  const layers = members.filter(t => t.kind !== "group");
  const frames = layers.filter(t => {
    let child = t;
    while (child.parent && child.parent !== command.id) {
      const parent = targets.get(child.parent)!;
      if (parent.frameId && targets.get(parent.frameId) !== t) return false;
      child = parent;
    }
    return true;
  });
  const frame = selectionFrame(frames);
  ensure(frame, "Le groupe ne comporte aucun élément visible.");
  const before = { ...frame, flipX: false, flipY: false };
  const after = { ...before, ...groupDestination(frame, command) };
  ensure(Math.max(after.width, after.height) <= Math.max(8000, frame.width, frame.height),
    "Le groupe dépasse les dimensions autorisées.");
  for (const layer of layers) {
    const next = transformGeometry(layer, before, after);
    ensure(next.width >= Math.min(1, layer.width) && next.height >= Math.min(1, layer.height) &&
      Math.max(next.width, next.height, Math.abs(next.x), Math.abs(next.y)) <= 8000, "Transformation hors limites.");
    Object.assign(layer, next);
  }
}
