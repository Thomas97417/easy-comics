import { cropOutline, cutPolygons, shapePoints } from "../panel-shapes";
import { bubbleOptions, checkBubble } from "./bubbles";
import type { BubbleShape } from "../bubble-style";
import type { AgentCommand, AgentContext } from "./commands";

type Snapshot = AgentContext["layers"][number];
type Size = { width: number; height: number };
type Target = Size &
  Pick<Snapshot, "kind" | "parent" | "frameId" | "polygon" | "overflow" | "text"> & {
    pageId: string;
    editable: boolean;
    sound?: boolean;
    bubbleShape?: BubbleShape;
    copied?: boolean;
  };

export class PlanIssue extends Error {
  constructor(message: string, readonly reason: "invalid" | "locked" | "missing" | "page" | "duplicate" | "frame") {
    super(message);
  }
}

export function ensure(
  ok: unknown,
  message = "Découpage invalide. Précisez les cases ou les calques à modifier.",
  reason: PlanIssue["reason"] = "invalid",
): asserts ok {
  if (!ok) throw new PlanIssue(message, reason);
}

// The selection is only a hint. Inherit locks even if the snapshot only marks the group.
export function lockedLayerIds(layers: AgentContext["layers"]) {
  const byId = new Map(layers.map((layer) => [layer.id, layer]));
  const protectedIds = new Set<string>();
  for (const layer of layers) {
    const parents = new Set<string>();
    let parent = layer.parent;
    while (parent && !parents.has(parent)) {
      parents.add(parent);
      parent = byId.get(parent)?.parent;
    }
    if (parent || layer.locked || [...parents].some((id) => byId.get(id)?.locked !== false)) {
      protectedIds.add(layer.id);
      // Moving a whole group would also move its locked children.
      for (const id of parents) protectedIds.add(id);
    }
  }
  return protectedIds;
}

// Simulate the tree without assets. A frame remains the first child of its mask.
// Internal groups use a prefix that can never be a user or provider alias.
export function planLayers(context: AgentContext) {
  const targets = new Map<string, Target>();
  const protectedIds = lockedLayerIds(context.layers);
  for (const layer of context.layers) {
    targets.set(layer.id, {
      pageId: context.active,
      kind: layer.kind,
      editable: !protectedIds.has(layer.id),
      width: layer.bounds?.width ?? 1,
      height: layer.bounds?.height ?? 1,
      parent: layer.parent,
      frameId: layer.frameId,
      overflow: layer.overflow,
      polygon: layer.polygon,
      text: layer.text,
      sound: !!layer.sound,
      bubbleShape: layer.bubbleStyle?.shape,
    });
  }

  return function forPage(pageId: string) {
    function lookup(id: string) {
      const t = targets.get(id);
      ensure(t && t.pageId === pageId, "Calque indisponible sur cette planche. Vérifiez son identifiant.", "missing");
      return t;
    }
    function edit(id: string) {
      const t = lookup(id);
      ensure(t.editable, "Calque indisponible. Vérifiez les verrous des calques et groupes.", "locked");
      return t;
    }
    function insert(id: string, kind: Target["kind"], size: Size) {
      ensure(!targets.has(id), "Chaque nouvel élément doit avoir un identifiant unique.", "duplicate");
      const t: Target = { pageId, kind, editable: true, width: size.width, height: size.height };
      targets.set(id, t);
      return t;
    }
    function ancestors(t: Target) {
      const result: string[] = [];
      while (t.parent) {
        ensure(!result.includes(t.parent));
        result.push(t.parent);
        t = lookup(t.parent);
      }
      return result;
    }
    function owner(t: Target) {
      return t.parent ? lookup(t.parent).frameId : undefined;
    }
    function panel(id: string) {
      const frame = edit(id);
      ensure(frame.kind === "panel" || frame.kind === "image", "La cible doit être une case ou une image.");
      if (owner(frame) === id) edit(frame.parent!);
      else ensure(!ancestors(frame).some((p) => lookup(p).frameId), "Utilisez le cadre de la case comme masque.");
      return frame;
    }
    function attach(id: string, frameId: string, overflow = false) {
      const child = edit(id);
      const frame = panel(frameId);
      ensure(id !== frameId && child.kind !== "group" && owner(child) !== id, "Impossible d’imbriquer les cadres.");
      if (owner(frame) !== frameId) {
        const name = ":" + frameId;
        const group = insert(name, "group", frame);
        group.frameId = frameId;
        group.parent = frame.parent;
        frame.parent = name;
      }
      child.parent = frame.parent;
      child.overflow = overflow;
    }
    function cut(c: Extract<AgentCommand, { tool: "cutPanel" }>) {
      const frame = panel(c.id);
      const parts = cutPolygons(frame, c);
      ensure(parts.length === 2, "La coupe doit produire deux cases valides. Ajustez le trait ou l’espace.");
      const [a, b] = parts.map((points) => cropOutline(frame, points));
      const second = insert(c.secondId, frame.kind, b);
      second.polygon = b.polygon;
      second.copied = frame.kind === "image";
      second.parent = owner(frame) === c.id ? lookup(frame.parent!).parent : frame.parent;
      frame.width = a.width;
      frame.height = a.height;
      frame.polygon = a.polygon;
    }
    function move(c: Extract<AgentCommand, { tool: "removeFromPanel" | "moveLayer" }>) {
      const layer = edit(c.id);
      ensure(owner(layer) !== c.id, "Le cadre reste au fond de la case.");
      if (c.tool === "removeFromPanel") {
        ensure(layer.parent && owner(layer), "Le calque doit appartenir à la case.");
        layer.parent = lookup(layer.parent).parent;
        layer.overflow = false;
        return;
      }
      const target = lookup(c.targetId);
      ensure(
        c.id !== c.targetId && layer.parent === target.parent && owner(target) !== c.targetId,
        "Choisissez deux calques du même groupe.",
      );
      ensure(
        !owner(layer) || !!layer.overflow === !!target.overflow,
        "Les éléments qui débordent restent au premier plan.",
      );
    }
    function group(id: string, ids: string[], size: Size) {
      const selected = new Set(ids);
      ensure(selected.size === ids.length);
      const paths = ids.map((key) => {
        const t = edit(key);
        const path = ancestors(t);
        ensure(owner(t) !== key && !path.some((p) => selected.has(p)), "Regroupement impossible dans cette case.");
        return path;
      });
      const parent = paths[0].find((key) => paths.every((path) => path.includes(key)));
      insert(id, "group", size).parent = parent;
      for (const key of ids) edit(key).parent = id;
    }
    function update(id: string, patch: Extract<AgentCommand, { tool: "updateLayer" }>["patch"]) {
      const t = edit(id);
      validatePatch(t, patch);
      if (t.kind === "bubble") t.bubbleShape = checkBubble(t.bubbleShape, patch);
      if (patch.overflow !== undefined) {
        ensure(owner(t) && owner(t) !== id, "Le débordement concerne un calque dans une case.");
        t.overflow = patch.overflow;
      }
      if (
        owner(t) === id &&
        ["x", "y", "width", "height", "rotation", "flipX", "flipY", "polygon", "shape"].some((k) => k in patch)
      ) {
        edit(t.parent!);
      }
      if (patch.shape || patch.polygon) t.polygon = shapePoints(patch.shape, patch.polygon);
      t.width = patch.width ?? t.width;
      t.height = patch.height ?? t.height;
      t.text = patch.text ?? t.text;
      if (patch.sound || patch.soundPreset) t.sound = true;
      if (t.sound) ensure((t.text?.length ?? 0) <= 120, "Une onomatopée contient au maximum 120 caractères.");
      if (patch.locked) {
        t.editable = false;
        for (const parent of ancestors(t)) lookup(parent).editable = false;
      }
    }
    return { exists: (id: string) => targets.has(id), edit, insert, panel, attach, cut, move, group, update };
  };
}

function validatePatch(t: Target, patch: Extract<AgentCommand, { tool: "updateLayer" }>["patch"]) {
  ensure(t.kind !== "group" && Object.keys(patch).length);
  ensure(patch.locked !== false, "Seul le créateur peut déverrouiller un calque.", "locked");
  ensure(!patch.shape || !patch.polygon, "Choisissez une silhouette ou un polygone.");
  for (const key of Object.keys(patch)) {
    if (["text", "font", "fontSize", "align", "verticalAlign", "color", "textStroke"].includes(key))
      ensure(t.kind === "text" || t.kind === "bubble");
    if (key === "preset" || key in bubbleOptions) ensure(t.kind === "bubble");
    if (key === "fit" || key === "imagePlacement") ensure(t.kind === "image");
    if (key === "radius" || key === "polygon" || key === "shape") ensure(t.kind === "panel" || t.kind === "image");
    if (key === "effect") ensure(t.kind === "effect");
    if (key === "sound" || key === "soundPreset") ensure(t.kind === "text");
  }
  for (const value of [patch.effect, patch.sound, patch.textStroke]) {
    if (value) ensure(Object.keys(value).length);
  }
}
