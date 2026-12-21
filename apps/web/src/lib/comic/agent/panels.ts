import type { AgentCommand, AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { cutGroupId, cutParts, newFrameIds, type PanelCut } from "@my-better-t-app/backend/agent/cuts";
import { getImagePlacement } from "../image-placement";
import { decodedImage, loadImage } from "../images";
import { dropLayerEntry } from "../layer-move";
import { layerLocation, layerLocations, mapLayers, removeLayerEntries } from "../layer-stack";
import type { Layer, LayerEntry, Comic } from "../model";
import { cutGroup, insertInPanel, panelTarget, splitPanel } from "../panels/contents";
import { adjustCut, canAdjustCut } from "./composition/panorama";

// Mirror the manual tool when the proposal has one unambiguous cut on this page.
export function selectionAfterCut(
  { plan, pageIds, layerIds, pages }: {
    plan: AgentPlan; pageIds: Map<string, string>; layerIds: Map<string, string>; pages: Comic["pages"];
  }, pageId: string,
) {
  const cuts = plan.commands.filter((c): c is PanelCut => c.tool === "cutPanel" && pageIds.get(c.pageId) === pageId);
  if (cuts.length !== 1) return;
  const alias = cutGroupId(cuts[0]) ?? cuts[0].id;
  const id = layerIds.get(alias) ?? alias;
  const page = pages.find(p => p.id === pageId);
  if (page && layerLocation(page.layers, id)) return id;
}

export function frameFor(entries: LayerEntry[], id: string) {
  const panel = panelTarget(entries, id);
  if (!panel?.editable) throw new Error("Case indisponible ou verrouillée.");
  return panel.frame;
}

export function clipLayer(entries: LayerEntry[], id: string, layer: Layer, groupId: string) {
  const next = insertInPanel(entries, id, [layer], groupId);
  if (next === entries) throw new Error("Impossible d’ajouter ce calque à la case.");
  return next;
}

type LayerMove = Extract<AgentCommand, { tool: "placeInPanel" | "removeFromPanel" | "moveLayer" }>;

export function moveArtwork(
  entries: LayerEntry[],
  command: LayerMove,
  resolve: (id: string) => string,
  groupId: (id: string) => string,
) {
  const id = resolve(command.id);
  const location = layerLocation(entries, id);
  if (!location) throw new Error("Calque indisponible.");
  const { entry, ancestors } = location;
  const parent = ancestors.at(-1);
  if (command.tool === "placeInPanel") {
    if (entry.kind === "group") throw new Error("Choisissez un calque.");
    const remaining = removeLayerEntries(entries, new Set([id]), true);
    return clipLayer(
      remaining,
      resolve(command.panelId),
      { ...entry, overflow: !!command.overflow },
      groupId(command.panelId),
    );
  }
  if (command.tool === "moveLayer") {
    const target = layerLocation(entries, resolve(command.targetId));
    if (!target || target.ancestors.at(-1) !== parent) throw new Error("Choisissez deux calques du même groupe.");
    return dropLayerEntry(entries, id, {
      parentId: parent?.id ?? null,
      sibling: { id: target.entry.id, side: command.side },
    });
  }
  if (!parent?.panel) throw new Error("Aucune case parente.");
  const detached = dropLayerEntry(entries, id, {
    parentId: ancestors.at(-2)?.id ?? null,
    sibling: { id: parent.id, side: "above" },
  });
  return mapLayers(detached, (layer) =>
    layer.id === id && layer.overflow ? { ...layer, overflow: false } : layer,
  );
}

// Resolve automatic cover/contain cropping before splitting an illustrated frame.
export async function prepareCuts(comic: Comic, plan: AgentPlan, images: ReadonlyMap<string, Blob>) {
  for (const command of plan.commands) {
    if (command.tool !== "cutPanel") continue;
    const page = comic.pages.find((item) => item.id === command.pageId);
    const panel = page && panelTarget(page.layers, command.id);
    const frame = panel?.frame;
    const source = images.get(command.id) ?? (frame?.kind === "image" && !frame.imagePlacement ? frame.source : undefined);
    if (source) await loadImage(source);
    else if (frame?.kind === "image" && !panel?.group && canAdjustCut(frame, command)) {
      // The placement is already known. Optional contrast checks must not block a cut.
      await loadImage(frame.source).catch(() => undefined);
    }
  }
}

export function refineCut(entries: LayerEntry[], id: string, command: PanelCut) {
  const panel = panelTarget(entries, id);
  // Shifting a mask could change which piece inherits an existing child.
  return panel && !panel.group ? adjustCut(panel.frame, command) : command;
}

export function cutArtwork(
  entries: LayerEntry[],
  id: string,
  command: PanelCut,
  allocate: (key: string) => string,
  draft: boolean,
) {
  const frame = frameFor(entries, id);
  const parts = cutParts(frame, command);
  const image = frame.kind === "image" ? decodedImage(frame.source) : undefined;
  const placement =
    frame.kind === "image" ? (frame.imagePlacement ?? (image && getImagePlacement(frame, image))) : undefined;
  if (frame.kind === "image" && !placement && !draft)
    throw new Error("Attendez le chargement de l’image avant la découpe.");
  const ids = newFrameIds(command);
  const groupAlias = cutGroupId(command);
  const group = groupAlias ? cutGroup(entries, allocate(groupAlias)) : undefined;
  const seen = new Set<string>();
  let index = 0;
  function duplicate(other: LayerEntry, first: LayerEntry) {
    if (!index) for (const { entry } of layerLocations([first])) seen.add(entry.id);
    const alias = ids[index++];
    function copy(entry: LayerEntry): LayerEntry {
      // Keep the original alias on the first piece that actually contains the layer.
      if (!seen.has(entry.id)) {
        for (const item of layerLocations([entry])) seen.add(item.entry.id);
        return entry;
      }
      const key = entry.id === id ? alias : ":cut:" + alias + ":" + entry.id;
      const next = allocate(key);
      return entry.kind === "group"
        ? { ...entry, id: next, layers: entry.layers.map(copy) }
        : { ...entry, id: next };
    }
    return copy(other);
  }
  const next = splitPanel(entries, id, parts, placement, { duplicate, group });
  if (next === entries) throw new Error("Cette découpe ne forme pas les cases attendues.");
  return next;
}
