import { useState } from "react";
import { layerImage, limitDraftImages, studioImages, type DraftImage } from "@/lib/comic/agent/annotation-images";
import type { ComicPage, LayerEntry } from "@/lib/comic/model";
import type { ImageGalleryItem } from "./image-gallery";

export type DraftGallery = {
  items: ImageGalleryItem[];
  remove: (index: number) => void;
  notice?: string;
};

function preview(draftKey: string, ref: DraftImage): ImageGalleryItem {
  const { id } = ref;
  return "file" in ref
    ? { id, title: ref.label, variant: "attachment", source: { kind: "saved", draftKey, file: ref.file } }
    : { id, title: ref.image.name.trim() || "Image", variant: "attachment", source: { kind: "image", file: ref.image.source } };
}

export function useDraftImages(draftKey: string, annotated: DraftImage[]) {
  const [pinned, setPinned] = useState<DraftImage[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);

  // A removal survives edits to the note, but expires with the last note on that image.
  const excluded = removed.filter((id) => annotated.some((item) => item.id === id));
  if (excluded.length !== removed.length) setRemoved(excluded);

  function attach(page: ComicPage, selection: LayerEntry[]) {
    const images = selection.flatMap((entry) => studioImages(page, entry.id));
    if (!images.length) return;
    setPinned((previous) => {
      const unique = new Map(previous.map((ref) => [ref.id, ref]));
      for (const image of images) {
        const ref = layerImage(page.id, image);
        unique.set(ref.id, ref);
      }
      return [...unique.values()];
    });
  }

  function gallery(refs: DraftImage[]) {
    const { images, notice } = limitDraftImages(refs);
    const remove = (index: number) => {
      const { id } = images[index];
      setPinned((previous) => previous.filter((item) => item.id !== id));
      if (annotated.some((item) => item.id === id)) setRemoved((previous) => [...previous, id]);
    };
    return { images, items: images.map((ref) => preview(draftKey, ref)), remove, notice };
  }

  // The floating toolbar sends notes only. A matching annotation takes precedence
  // over the suggestion so its original note index survives the merge.
  const notes = annotated.filter((item) => !excluded.includes(item.id));
  const combined = new Map(pinned.map((item) => [item.id, item]));
  for (const item of notes) combined.set(item.id, item);
  return {
    attach, chat: gallery([...combined.values()]), batch: gallery(notes),
    clear: () => setPinned([]),
  };
}
