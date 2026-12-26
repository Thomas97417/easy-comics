import { useMemo } from "react";
import type { BubbleLayer, ComicPage, Layer } from "@/lib/comic/model";
import { layerLocations, mapLayers } from "@/lib/comic/layer-stack";
import { createDraftPainter } from "@/lib/comic/paint";
import { ComicSurface } from "./comic-surface";
import { useDraftValue } from "@/hooks/use-draft-value";
import type { TextFieldDraft } from "./use-studio-text-draft";

type Props = {
  page: ComicPage;
  webtoon?: boolean;
  layers: Layer[];
  draftLayers: Layer[];
  dimmed?: Set<string>;
  textDraft?: TextFieldDraft;
  bubbleToAdd?: BubbleLayer | null;
};

export function CanvasArtwork({ page, webtoon, layers, draftLayers, textDraft, bubbleToAdd, dimmed }: Props) {
  const text = useDraftValue(textDraft);
  const replies = useDraftValue(textDraft?.replies);
  const font = useDraftValue(textDraft?.font);
  const painted = useMemo(() => {
    if (bubbleToAdd) return [...layers, bubbleToAdd];
    if (dimmed?.size) return draftLayers.map((layer) =>
      dimmed.has(layer.id) ? { ...layer, opacity: layer.opacity * 0.12 } : layer);
    if (text === null && replies === null && font === null) return draftLayers;
    return draftLayers.map((layer) => {
      if (layer.id !== textDraft?.layerId || layer.locked ||
        (layer.kind !== "text" && layer.kind !== "bubble")) return layer;
      return { ...layer, text: text ?? layer.text, ...replies, font: font ?? layer.font };
    });
  }, [text, replies, font, textDraft, draftLayers, dimmed, bubbleToAdd, layers]);
  const first = painted === layers ? -1 : painted.findIndex((layer, index) => layer !== layers[index]);
  const masked = useMemo(() => layerLocations(page.layers).some(({ entry }) =>
    entry.kind === "group" && entry.panel), [page.layers]);
  const paintDraft = useMemo(
    () => masked ? undefined : createDraftPainter(page, layers, first),
    [page, layers, first, masked],
  );
  const preview = useMemo(() => {
    if (bubbleToAdd && masked) return { page: { ...page, layers: [...page.layers, bubbleToAdd] } };
    if (first < 0) return { page };
    const byId = new Map(painted.map(layer => [layer.id, layer]));
    return {
      page: { ...page, layers: masked ? mapLayers(page.layers, layer => byId.get(layer.id) ?? layer) : painted },
      paintDraft: paintDraft && ((canvas: HTMLCanvasElement) => paintDraft(canvas, painted)),
    };
  }, [first, page, painted, paintDraft, masked, bubbleToAdd]);

  return (
    <ComicSurface
      {...preview}
      label={webtoon ? page.name : `Planche ${page.name}`}
      className="block size-full"
    />
  );
}
