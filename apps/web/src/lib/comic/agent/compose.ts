import type { AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { validatePlan } from "@my-better-t-app/backend/agent/validate";
import { pageChanges } from "@my-better-t-app/backend/agent/pages";
import { fitPageSettings } from "@my-better-t-app/backend/page-settings";
import { layerReferences } from "@my-better-t-app/backend/agent/references";
import { newFrameIds } from "@my-better-t-app/backend/agent/cuts";
import { shapePoints } from "@my-better-t-app/backend/panel-shapes";
import { applyAppearance, createArtwork } from "./appearance";
import { clipLayer, cutArtwork, frameFor, moveArtwork, refineCut } from "./panels";
import { panelEdits } from "../panels/transform";
import { groupLayers } from "../layer-groups";
import { modifyGroup } from "./groups";
import { layerLocation, layerLocations, mapLayers } from "../layer-stack";
import { fillFrame, layoutPanels, newPage, newPanel } from "../model";
import type { Comic, ComicPage, Layer } from "../model";
import { encodeComicFile } from "../project-file";
import { readProject } from "./project";

export type Scope = { active: string; selection: string[]; refineCuts?: boolean };
type ProposalIds = { pageIds: ReadonlyMap<string, string>; layerIds: ReadonlyMap<string, string> };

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
  const { plan } = validatePlan(value, context);
  const pages = new Map<string, ComicPage>();
  let coverPageId = comic.coverPageId;
  const ids = new Map<string, string>();
  const cutAdjustments = new Map<string, number>();
  const existing = new Set(context.layers.map((item) => item.id));
  const modifiedIds = new Set(plan.commands.flatMap(layerReferences).filter((key) => existing.has(key)));
  function allocate(key: string) {
    const id = ids.get(key) ?? previousIds?.layerIds.get(key) ?? crypto.randomUUID();
    ids.set(key, id);
    return id;
  }
  const groupId = (id: string) => allocate(":panel:" + id);
  const resolve = (id: string) => ids.get(id) ?? id;
  for (const c of plan.commands) {
    if (c.tool === "createPage" || c.tool === "updatePage") {
      const page = c.tool === "createPage" ? newPage(c.name, c) : pages.get(c.pageId) ?? active;
      if (c.tool === "createPage") page.id = previousIds?.pageIds.get(c.pageId) ?? page.id;
      const { settings, makeCover } = pageChanges(c);
      if (makeCover) coverPageId = page.id;
      pages.set(c.pageId, fitPageSettings({ ...page, ...settings }));
      continue;
    }
    const page = pages.get(c.pageId) ?? active;
    let layers = page.layers;
    function add(id: string, entry: Layer, panelId?: string) {
      entry.id = previousIds?.layerIds.get(id) ?? entry.id;
      ids.set(id, entry.id);
      layers = panelId ? clipLayer(layers, resolve(panelId), entry, groupId(panelId)) : [...layers, entry];
    }
    function update(id: string, transform: (layer: Layer) => Layer) {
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
        frames.forEach((frame, i) => {
          const { id, shape, polygon } = c.frames[i];
          add(id, { ...frame, name: "Case " + (i + 1), polygon: shapePoints(shape, polygon) });
        });
        break;
      }
      case "editImage":
      case "generateImage": {
        const source = images.get(c.id);
        if (!source && !draft) throw new Error("Illustration manquante.");
        if (c.tool === "generateImage" && !layerLocation(layers, resolve(c.id))) {
          const parent = c.panelId ? frameFor(layers, resolve(c.panelId)) : undefined;
          const box =
            c.bounds ?? (parent && { x: parent.x, y: parent.y, width: parent.width, height: parent.height });
          add(
            c.id,
            { ...newPanel(page, box), rotation: parent?.rotation ?? 0, name: "Illustration", border: 0 },
            c.panelId,
          );
        }
        update(c.id, (frame) => {
          if (frame.kind !== "panel" && frame.kind !== "image") throw new Error("Case incompatible.");
          const filled = fillFrame(frame, source ?? new Blob());
          if (frame.kind === "image") filled.imagePlacement = frame.imagePlacement;
          return filled;
        });
        break;
      }
      case "addEffect":
      case "addSound":
      case "addBubble":
      case "addText": {
        const parent = c.panelId ? frameFor(layers, resolve(c.panelId)) : undefined;
        add(c.id, createArtwork(page, c, parent), c.panelId);
        break;
      }
      case "placeInPanel":
      case "removeFromPanel":
      case "moveLayer":
        layers = moveArtwork(layers, c, resolve, groupId);
        break;
      case "cutPanel": {
        const flexible = scope.refineCuts && !draft && !c.fixed && !plan.commands.some(other =>
          other !== c && other.tool === "cutPanel" && (other.id === c.id || newFrameIds(c).includes(other.id)));
        const cut = flexible ? refineCut(layers, resolve(c.id), c) : c;
        if (cut !== c) cutAdjustments.set(page.id, (cutAdjustments.get(page.id) ?? 0) + 1);
        layers = cutArtwork(layers, resolve(c.id), cut, allocate, draft);
        if (layerLocations(layers).length > 600) throw new Error("Trop de calques après cette découpe.");
        break;
      }
      case "updateLayer": {
        const { x, y, width, height, rotation, flipX, flipY } = c.patch;
        const patch = Object.fromEntries(
          Object.entries({ x, y, width, height, rotation, flipX, flipY }).filter(
            ([, value]) => value !== undefined,
          ),
        );
        const edits = panelEdits(layers, [{ id: resolve(c.id), patch }]);
        update(c.id, (layer) => applyAppearance(page, layer, c.patch));
        if (edits.length > 1) {
          const children = new Map(edits.slice(1).map((edit) => [edit.id, edit.patch]));
          layers = mapLayers(layers, (layer) =>
            children.has(layer.id) ? { ...layer, ...children.get(layer.id) } : layer,
          );
          for (const id of children.keys()) if (existing.has(id)) modifiedIds.add(id);
        }
        break;
      }
      case "transformGroup":
      case "ungroupLayers":
        layers = modifyGroup(layers, resolve(c.id), c, modifiedIds, existing);
        break;
      case "groupLayers": {
        const id = allocate(c.id);
        const next = groupLayers(layers, new Set(c.ids.map(resolve)), {
          id,
          kind: "group",
          locked: false,
          name: c.name,
        });
        if (next === layers) throw new Error("Regroupement impossible. Vérifiez les calques et les verrous.");
        layers = next;
        break;
      }
    }
    pages.set(c.pageId, { ...page, layers });
  }
  const touched = [...pages.values()];
  const result = {
    ...comic,
    ...(coverPageId && { coverPageId }),
    pages: [...comic.pages.map((p) => pages.get(p.id) ?? p), ...touched.filter((p) => p.id !== active.id)],
  };
  // Enforce the exact manifest and binary size constraints before touching undo history.
  encodeComicFile(result);
  return {
    comic: result,
    pages: result.pages.filter((p) => touched.some((t) => p.id === t.id)),
    pageIds: new Map([...pages].map(([id, page]) => [id, page.id])),
    layerIds: ids,
    cutAdjustments,
    modifiedLayers: { pageId: scope.active, ids: modifiedIds },
  };
}
