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

export function GeneratedImages({ draftKey, turn, generation }: {
  draftKey: string;
  turn: Turn;
  generation?: { total: number; targets: Map<number, string>; turns: Turn[] };
}) {
  const images = turn.outputs.map<ImageGalleryItem>((file, index) => ({
    id: `${file}:${index}`,
    source: { kind: "saved", draftKey, file },
    title: `Illustration ${index + 1}`,
    variant: "illustration",
  }));
  const image = images.length + 1;
  const drawing = generation && turn.operations?.find((op) =>
    op.tool === "illustration" && op.image === image && op.status === "running");
  const pending = generation && image <= generation.total && (
    <IllustrationProgress
      image={image}
      total={generation.total}
      target={generation.targets.get(image)}
      startedAt={drawing?.startedAt}
      model={turn.settings.imageModel}
      turns={generation.turns}
    />
  );
  return <ImageGallery images={images} kind="illustrations" pending={pending} />;
}
