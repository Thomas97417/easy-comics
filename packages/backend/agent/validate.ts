import { maxComicPages, webtoonWidth } from "../comic-file";
import { planSchema, isImageCommand, type AgentContext, type AgentPlan } from "./commands";

type Kind = AgentContext["layers"][number]["kind"];
type Target = { pageId: string; kind: Kind; editable: boolean; width: number; height: number };
export type Drawing = { id: string; prompt: string; aspect: number; edit: boolean };

function ensure(
  ok: unknown,
  message = "Découpage invalide. Précisez les cases ou les calques à modifier.",
): asserts ok {
  if (!ok) throw new Error(message);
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

// Resolve the same identifiers, authorization and dimensions before billing and before rendering.
export function validatePlan(value: unknown, context: AgentContext) {
  const plan = planSchema.parse(value);
  const pages = new Map(context.pages.map((page) => [page.id, page]));
  const targets = new Map<string, Target>();
  const protectedIds = lockedLayerIds(context.layers);
  for (const layer of context.layers) {
    targets.set(layer.id, {
      pageId: context.active,
      kind: layer.kind,
      editable: !protectedIds.has(layer.id),
      width: layer.bounds?.width ?? 1,
      height: layer.bounds?.height ?? 1,
    });
  }
  const drawings: Drawing[] = [];
  const touched = new Set<string>();
  for (const c of plan.commands) {
    const { pageId } = c;
    touched.add(pageId);
    ensure(touched.size <= 4, "Limite de quatre planches par demande.");
    if (c.tool === "createPage") {
      ensure(context.webtoon || c.gapAfter === undefined, "L’espace entre séquences est réservé aux webtoons.");
      ensure(!context.webtoon || c.width === webtoonWidth, "Une séquence Webtoon doit faire 1080 px de large.");
      ensure(!pages.has(pageId) && pages.size < maxComicPages);
      pages.set(pageId, { ...c, id: pageId });
      continue;
    }
    const page = pages.get(pageId);
    ensure(page && (pageId === context.active || !context.pages.some((p) => p.id === pageId)));
    function insert(id: string, kind: Kind, dimensions: { width: number; height: number }) {
      ensure(!targets.has(id));
      targets.set(id, { pageId, kind, editable: true, width: dimensions.width, height: dimensions.height });
    }
    function edit(id: string) {
      const t = targets.get(id);
      ensure(
        t && t.pageId === pageId && t.editable,
        "Calque indisponible sur cette planche. Vérifiez son identifiant et les verrous des calques et groupes.",
      );
      return t;
    }
    if (c.tool === "createLayout") {
      const counts = { strips: 3, grid: 4, split: 2, custom: c.frames.length };
      ensure(c.frames.length === counts[c.layout]);
      for (const frame of c.frames) {
        if (c.layout === "custom") {
          ensure(frame.bounds);
          const { x, y, width, height } = frame.bounds;
          ensure(x >= 0 && y >= 0 && x + width <= page.width && y + height <= page.height);
          insert(frame.id, "panel", frame.bounds);
        } else {
          insert(frame.id, "panel", {
            width: page.width / (c.layout === "strips" ? 1 : 2),
            height: page.height / (c.layout === "grid" ? 2 : c.layout === "split" ? 1 : 3),
          });
        }
      }
    } else if (isImageCommand(c)) {
      if (c.tool === "generateImage" && !targets.has(c.id)) {
        ensure(c.bounds);
        insert(c.id, "panel", c.bounds);
      }
      const t = edit(c.id);
      ensure(t.kind === (c.tool === "editImage" ? "image" : "panel"));
      ensure(!drawings.some((d) => d.id === c.id));
      t.kind = "image";
      drawings.push({ id: c.id, prompt: c.prompt, aspect: t.width / t.height, edit: c.tool === "editImage" });
      ensure(drawings.length <= 16, "Limite de seize illustrations par demande.");
    } else if (c.tool === "groupLayers") {
      ensure(new Set(c.ids).size === c.ids.length);
      c.ids.forEach(edit);
      insert(c.id, "group", page);
    } else if (c.tool === "updateLayer") {
      const t = edit(c.id);
      ensure(t.kind !== "group" && Object.keys(c.patch).length);
      for (const key of Object.keys(c.patch)) {
        if (["text", "font", "fontSize", "align", "color"].includes(key))
          ensure(t.kind === "text" || t.kind === "bubble");
        if (key === "preset" || key === "bubbleTail") ensure(t.kind === "bubble");
        if (key === "fit" || key === "imagePlacement") ensure(t.kind === "image");
        if (key === "radius") ensure(t.kind === "panel" || t.kind === "image");
      }
      const tail = c.patch.bubbleTail;
      if (tail) {
        ensure(Object.keys(tail).length);
        ensure(!tail.target || tail.tailShape !== "none", "Choisissez une queue visible pour désigner une cible.");
      }
      t.width = c.patch.width ?? t.width;
      t.height = c.patch.height ?? t.height;
    } else {
      insert(c.id, c.tool === "addBubble" ? "bubble" : "text", c.bounds);
    }
  }
  return { plan, drawings };
}

export function revisePlan(plan: AgentPlan, changes: { index: number; value: string }[]): AgentPlan {
  const commands = [...plan.commands];
  for (const { index, value } of changes) {
    const c = commands[index];
    ensure(c);
    if (isImageCommand(c)) {
      if (c.prompt !== value.trim()) {
        const { scene, ...picture } = c;
        commands[index] = { ...picture, prompt: value };
      }
    }
    else if (c.tool === "addText" || c.tool === "addBubble") commands[index] = { ...c, text: value };
    else if (c.tool === "updateLayer" && c.patch.text)
      commands[index] = { ...c, patch: { ...c.patch, text: value } };
    else if (c.tool === "createPage") commands[index] = { ...c, name: value };
    else ensure(false);
  }
  return { ...plan, commands };
}
