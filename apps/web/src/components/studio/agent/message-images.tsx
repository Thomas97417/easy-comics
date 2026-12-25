import { pendingRetouch } from "@my-better-t-app/backend/agent/retouch";
import { ImageGallery, type ImageGalleryItem } from "./image-gallery";
import { IllustrationProgress } from "./illustration-progress";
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

export function GeneratedImages({ draftKey, turn, generationTotal }: {
  draftKey: string;
  turn: Turn;
  generationTotal: number;
}) {
  const images = turn.outputs.map<ImageGalleryItem>((file, index) => ({
    id: `${file}:${index}`,
    source: { kind: "saved", draftKey, file },
    title: `Illustration ${index + 1}`,
    variant: "illustration",
  }));
  const image = pendingRetouch(turn)?.image ?? images.length + 1;
  const pending = image <= generationTotal && (
    <IllustrationProgress
      image={image}
      total={generationTotal}
      startedAt={turn.operations?.find((op) =>
        op.tool === "illustration" && op.image === image && op.status === "running")?.startedAt}
    />
  );
  return <ImageGallery images={images} kind="illustrations" pending={pending} />;
}
