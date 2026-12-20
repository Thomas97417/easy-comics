import type { LayerIndex } from "@/lib/comic/layer-index";
import { panelFrame, removeLayerEntries } from "@/lib/comic/layer-stack";
import { newText, type ComicPage, type LayerEntry, type Layer, type ImagePlacement } from "@/lib/comic/model";
import type { useLayerSelection } from "./use-layer-selection";
import { insertInPanel, isFrame, panelTarget, splitPanel } from "@/lib/comic/panels/contents";
import { panelCenter, type Cut, cutPolygons } from "@/lib/comic/panels/geometry";
import { bubblePresets } from "@/lib/comic/bubbles/presets";

export function panelActions(
  page: ComicPage,
  layerIndex: LayerIndex,
  selection: ReturnType<typeof useLayerSelection>,
  protectedIds: ReadonlySet<string>,
  canEditSelection: boolean,
  changeStack: (update: (entries: LayerEntry[]) => LayerEntry[]) => void,
) {
  const { selectedEntries, selectLayer } = selection;
  const { layer, group } = selection;
  const parent = layer && layerIndex.byId.get(layer.id)?.ancestors.filter((group) => group.panel).at(-1);
  const container = panelFrame(group ?? parent);
  const frame = container ?? (isFrame(layer) ? layer : undefined);
  const panel = frame && panelTarget(page.layers, frame.id);
  const canEditFrame = !!panel?.editable && !protectedIds.has(panel.target.entry.id);
  const canClip =
    selectedEntries.length >= 2 &&
    canEditSelection &&
    selectedEntries.filter(isFrame).length > 0 &&
    selectedEntries.every(
      (entry) => entry.kind !== "group" && !layerIndex.byId.get(entry.id)?.ancestors.some((g) => g.panel),
    );

  function addToPanel(frameId: string, added: Layer[]) {
    const groupId = crypto.randomUUID();
    changeStack((entries) => insertInPanel(entries, frameId, added, groupId));
    // Keep the frame ready to move when its new artwork fills the whole case.
    const last = added.at(-1);
    selectLayer(last?.kind === "text" || last?.kind === "bubble" ? last.id : frameId);
  }

  function addPanelText(kind: "bubble" | "text") {
    if (!frame || !canEditFrame) return;
    const text = newText(page, kind);
    const mid = panelCenter(frame);
    const ratio = Math.min(1, (frame.width * 0.84) / text.width, (frame.height * 0.8) / text.height);
    const width = text.width * ratio,
      height = text.height * ratio;
    addToPanel(frame.id, [
      {
        ...text,
        ...(kind === "bubble" ? bubblePresets[0].appearance : {}),
        x: mid.x - width / 2,
        y: mid.y - height / 2,
        width,
        height,
        fontSize: Math.max(6, Math.round(text.fontSize * ratio)),
      },
    ]);
  }

  function clipSelection() {
    if (!canClip) return;
    const mask = selectedEntries.find((entry) => entry.kind === "panel") ?? selectedEntries.find(isFrame)!;
    const groupId = crypto.randomUUID();
    const contents = selectedEntries.filter((entry) => entry !== mask);
    changeStack((entries) => {
      const remaining = removeLayerEntries(entries, new Set(contents.map((entry) => entry.id)), true);
      const next = insertInPanel(remaining, mask.id, contents, groupId);
      return next === remaining ? entries : next;
    });
    selectLayer(mask.id);
  }

  function attachLayer(frameId: string) {
    if (!layer || layer.locked || frameId === layer.id || panel?.group) return;
    const mask = panelTarget(page.layers, frameId);
    if (!mask?.editable || protectedIds.has(mask.target.entry.id)) return;
    const mid = panelCenter(mask.frame);
    const moved = { ...layer, x: mid.x - layer.width / 2, y: mid.y - layer.height / 2, overflow: false };
    const groupId = crypto.randomUUID();
    changeStack((entries) => {
      const remaining = removeLayerEntries(entries, new Set([layer.id]), true);
      const next = insertInPanel(remaining, frameId, [moved], groupId);
      return next === remaining ? entries : next;
    });
    if (layer.kind === "effect" || layer.kind === "image") selectLayer(frameId);
  }

  function cutPanel(cut: Cut | Cut[], placement?: ImagePlacement, groupAfterCut = true) {
    if (!frame || !canEditFrame) return;
    const parts = cutPolygons(frame, cut);
    if (!parts.length) return;
    const names = new Set(layerIndex.locations.map(({ entry }) => entry.name));
    let number = 1;
    while (names.has(`Découpe ${number}`)) number++;
    const group = groupAfterCut ? { id: crypto.randomUUID(), name: `Découpe ${number}` } : undefined;
    const next = splitPanel(page.layers, frame.id, parts, placement, { group });
    if (next === page.layers) return;
    changeStack((entries) => (entries === page.layers ? next : entries));
    selectLayer(group?.id ?? frame.id);
  }

  return { frame, panel, canEditFrame, canClip, clipSelection, attachLayer, addToPanel, addPanelText, cutPanel };
}
