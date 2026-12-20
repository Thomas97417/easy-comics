import type { AgentCommand, AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { getImagePlacement } from "../image-placement";
import { decodedImage, loadImage } from "../images";
import { dropLayerEntry } from "../layer-move";
import { layerLocation, layerLocations, mapLayers, removeLayerEntries } from "../layer-stack";
import type { Layer, LayerEntry, Comic } from "../model";
import { insertInPanel, panelTarget, splitPanel } from "../panels/contents";
import { cutPolygons } from "../panels/geometry";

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
    const frame = page && layerLocation(page.layers, command.id)?.entry;
    const source =
      images.get(command.id) ?? (frame?.kind === "image" && !frame.imagePlacement ? frame.source : undefined);
    if (source) await loadImage(source);
  }
}

export function cutArtwork(
  entries: LayerEntry[],
  id: string,
  command: Extract<AgentCommand, { tool: "cutPanel" }>,
  allocate: (key: string) => string,
  draft: boolean,
) {
  const frame = frameFor(entries, id);
  const parts = cutPolygons(frame, command);
  const image = frame.kind === "image" ? decodedImage(frame.source) : undefined;
  const placement =
    frame.kind === "image" ? (frame.imagePlacement ?? (image && getImagePlacement(frame, image))) : undefined;
  if (frame.kind === "image" && !placement && !draft)
    throw new Error("Attendez le chargement de l’image avant la découpe.");
  function duplicate(second: LayerEntry, first: LayerEntry) {
    // Keep references to layers that moved entirely into the second panel.
    const shared = new Set(layerLocations([first]).map(({ entry }) => entry.id));
    function copy(entry: LayerEntry): LayerEntry {
      if (!shared.has(entry.id)) return entry;
      const key = entry.id === id ? command.secondId : ":cut:" + command.secondId + ":" + entry.id;
      const next = allocate(key);
      return entry.kind === "group"
        ? { ...entry, id: next, layers: entry.layers.map(copy) }
        : { ...entry, id: next };
    }
    return copy(second);
  }
  const next = splitPanel(entries, id, parts, placement, { duplicate });
  if (next === entries) throw new Error("Cette découpe ne forme pas deux cases.");
  return next;
}
