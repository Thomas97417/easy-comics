import { ImageGallery, type ImageGalleryItem } from "./image-gallery";
import type { Turn } from "./types";

export function MessageAttachments({ draftKey, turn }: { draftKey: string; turn: Turn }) {
  const images = turn.attachments.map<ImageGalleryItem>((file, index) => {
    const page = turn.referencePages?.find((reference) => reference.file === file);
    return {
      id: `${file}:${index}`,
      source: { kind: "saved", draftKey, file },
      title: page?.name ?? `Image jointe ${index + 1}`,
      variant: page ? "page" : "attachment",
    };
  });
  for (const { file, name } of turn.messageImages ?? []) {
    images.push({
      id: file,
      source: { kind: "saved", draftKey, file },
      title: name,
      variant: "attachment",
    });
  }
  return <ImageGallery images={images} kind="attachments" />;
}

export function GeneratedImages({ draftKey, outputs }: { draftKey: string; outputs: Turn["outputs"] }) {
  const images = outputs.map<ImageGalleryItem>((file, index) => ({
    id: `${file}:${index}`,
    source: { kind: "saved", draftKey, file },
    title: `Illustration ${index + 1}`,
    variant: "illustration",
  }));
  return <ImageGallery images={images} kind="illustrations" />;
}
