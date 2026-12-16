import { useMemo } from "react";
import type { ComicPage, Layer } from "@/lib/comic/model";
import { createDraftPainter } from "@/lib/comic/paint";
import { ComicSurface } from "./comic-surface";
import { useDraftText, type TextFieldDraft } from "./use-studio-text-draft";

type Props = {
  page: ComicPage;
  webtoon?: boolean;
  layers: Layer[];
  draftLayers: Layer[];
  textDraft?: TextFieldDraft;
};

export function CanvasArtwork({ page, webtoon, layers, draftLayers, textDraft }: Props) {
  const text = useDraftText(textDraft);
  const painted = useMemo(() => {
    if (text === null) return draftLayers;
    return draftLayers.map((layer) =>
      layer.id === textDraft?.layerId && !layer.locked &&
      (layer.kind === "text" || layer.kind === "bubble") && layer.text !== text
        ? { ...layer, text }
        : layer,
    );
  }, [text, textDraft, draftLayers]);
  const first = painted === layers ? -1 : painted.findIndex((layer, index) => layer !== layers[index]);
  const paintDraft = useMemo(
    () => createDraftPainter(page, layers, first),
    [page, layers, first],
  );
  const preview = useMemo(() => ({
    page: first < 0 ? page : { ...page, layers: painted },
    paintDraft: paintDraft && ((canvas: HTMLCanvasElement) => paintDraft(canvas, painted)),
  }), [first, page, painted, paintDraft]);

  return (
    <ComicSurface
      {...preview}
      label={webtoon ? page.name : `Planche ${page.name}`}
      className="block size-full"
    />
  );
}
