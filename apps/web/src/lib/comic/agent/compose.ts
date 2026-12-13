import type { AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { validatePlan } from "@my-better-t-app/backend/agent/validate";
import { bubblePresets } from "../bubbles/presets";
import { bubbleStyleOf } from "../bubbles/style";
import { aimBubbleTail } from "../bubbles/tail-edit";
import { groupLayers } from "../layer-groups";
import { layerLocation, mapLayers } from "../layer-stack";
import { fillFrame, layoutPanels, newPage, newPanel, newText } from "../model";
import type { Comic, ComicPage, Layer, LayerEntry } from "../model";
import { encodeComicFile } from "../project-file";
import { readProject } from "./project";

export type Scope = { active: string; selection: string[] };
type ProposalIds = { pageIds: ReadonlyMap<string, string>; layerIds: ReadonlyMap<string, string> };

function appearance(preset: string) {
  return bubblePresets.find((item) => item.id === preset)!.appearance;
}

export function compose(
  comic: Comic,
  scope: Scope,
  value: AgentPlan,
  images: ReadonlyMap<string, Blob>,
  draft = false,
  previousIds?: ProposalIds,
) {
  const original = comic.pages.find((p) => p.id === scope.active);
  if (!original && value.commands.some(({ pageId }) => pageId === scope.active)) {
    throw new Error("La page ciblée n’existe plus.");
  }
  const active = original ?? comic.pages[0];
  const context = readProject(comic, active, new Set(scope.selection));
  if (!original) {
    context.active = scope.active;
    context.layers = [];
  }
  // A group may have acquired new children since this request was sent.
  context.selection = original ? context.selection.filter((id) => scope.selection.includes(id)) : [];
  const { plan } = validatePlan(value, context);
  const pages = new Map<string, ComicPage>();
  const ids = new Map<string, string>();
  const modifiedIds = new Set<string>();
  const resolve = (id: string) => ids.get(id) ?? id;
  for (const c of plan.commands) {
    if (c.tool === "createPage") {
      const page = newPage(c.name, c);
      page.id = previousIds?.pageIds.get(c.pageId) ?? page.id;
      pages.set(c.pageId, page);
      continue;
    }
    const page = pages.get(c.pageId) ?? active;
    let layers = page.layers;
    function add(id: string, entry: LayerEntry) {
      entry.id = previousIds?.layerIds.get(id) ?? entry.id;
      ids.set(id, entry.id);
      layers = [...layers, entry];
    }
    function update(id: string, transform: (layer: Layer) => Layer) {
      if (!ids.has(id)) modifiedIds.add(id);
      let found = false;
      layers = mapLayers(layers, (layer) => {
        if (layer.id !== resolve(id) || layer.locked) return layer;
        found = true;
        return transform(layer);
      });
      if (!found) throw new Error("Ce calque est verrouillé ou indisponible.");
    }
    switch (c.tool) {
      case "createLayout": {
        const frames =
          c.layout === "custom"
            ? c.frames.map((frame) => newPanel(page, frame.bounds))
            : layoutPanels(page, c.layout);
        frames.forEach((frame, i) => add(c.frames[i].id, { ...frame, name: "Case " + (i + 1) }));
        break;
      }
      case "editImage":
      case "generateImage": {
        const source = images.get(c.id);
        if (!source && !draft) throw new Error("Illustration manquante.");
        if (c.tool === "generateImage" && !layerLocation(layers, resolve(c.id))) {
          add(c.id, { ...newPanel(page, c.bounds), name: "Illustration", border: 0 });
        }
        update(c.id, (frame) => {
          if (frame.kind !== "panel" && frame.kind !== "image") throw new Error("Case incompatible.");
          return fillFrame(frame, source ?? new Blob());
        });
        break;
      }
      case "addBubble":
      case "addText": {
        const { bounds, text, font, align, color, fontSize } = c;
        const layer = newText(page, c.tool === "addBubble" ? "bubble" : "text");
        add(c.id, {
          ...layer,
          ...bounds,
          text,
          font: font ?? layer.font,
          align: align ?? layer.align,
          color: color ?? layer.color,
          fontSize: fontSize ?? layer.fontSize,
          ...(c.tool === "addBubble" ? appearance(c.preset) : {}),
        });
        break;
      }
      case "updateLayer": {
        const { preset, bubbleTail, ...patch } = c.patch;
        update(c.id, (layer) => {
          const updated = { ...layer, ...(preset && appearance(preset)), ...patch };
          if (!bubbleTail || updated.kind !== "bubble") return updated;
          const { target, ...settings } = bubbleTail;
          const bubble = { ...updated, bubbleStyle: { ...bubbleStyleOf(updated), ...settings } };
          if (!target) return bubble;
          const point = { x: page.width * (target.x / 100), y: page.height * (target.y / 100) };
          return { ...bubble, bubbleStyle: aimBubbleTail(bubble, point, settings) };
        });
        break;
      }
      case "groupLayers": {
        const id = previousIds?.layerIds.get(c.id) ?? crypto.randomUUID();
        const next = groupLayers(layers, new Set(c.ids.map(resolve)), {
          id,
          kind: "group",
          locked: false,
          name: c.name,
        });
        if (next === layers)
          throw new Error("Regroupement impossible. Vérifiez la sélection et les verrous.");
        for (const target of c.ids) if (!ids.has(target)) modifiedIds.add(target);
        ids.set(c.id, id);
        layers = next;
        break;
      }
    }
    pages.set(c.pageId, { ...page, layers });
  }
  const touched = [...pages.values()];
  const result = {
    ...comic,
    pages: [...comic.pages.map((p) => pages.get(p.id) ?? p), ...touched.filter((p) => p.id !== active.id)],
  };
  // Enforce the exact manifest and binary size constraints before touching undo history.
  encodeComicFile(result);
  return {
    comic: result,
    pages: result.pages.filter((p) => touched.some((t) => p.id === t.id)),
    pageIds: new Map([...pages].map(([id, page]) => [id, page.id])),
    layerIds: ids,
    modifiedLayers: { pageId: scope.active, ids: modifiedIds },
  };
}
