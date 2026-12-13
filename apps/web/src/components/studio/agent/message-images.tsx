import { useEffect, useRef, useState } from "react";
import { Maximize2 } from "lucide-react";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import type { FileId } from "@/lib/comic/agent/files";
import { clamp } from "@/lib/comic/geometry";
import { cn } from "@/lib/utils";
import { MessageImagePreview } from "./message-image-preview";
import { Thumbnail, useSavedImage } from "./thumbnail";
import type { Turn } from "./types";

type MessageImage = {
  file: FileId;
  title: string;
  variant: "attachment" | "page" | "illustration";
};

function MessageImageTrigger({
  draftKey,
  file,
  title,
  variant,
  select,
}: MessageImage & { draftKey: string; select: () => void }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const { url } = useSavedImage(draftKey, file, shouldLoad);
  const page = variant === "page";
  const illustration = variant === "illustration";
  const openLabel = `Agrandir « ${title} »`;

  useEffect(() => {
    if (shouldLoad || !trigger.current) return;
    if (typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setShouldLoad(true);
      observer.disconnect();
    });
    observer.observe(trigger.current);
    return () => observer.disconnect();
  }, [shouldLoad]);

  return (
    <DialogTrigger
      ref={trigger}
      aria-label={openLabel}
      title={openLabel}
      onClick={select}
      className={cn(
        "group relative max-w-full rounded-md border text-left transition-colors enabled:cursor-zoom-in hover:border-brand/50",
        illustration
          ? "block aspect-[4/3] w-full overflow-hidden bg-muted"
          : "inline-flex items-center gap-2 bg-background/90 p-1 hover:bg-background",
      )}
    >
      <Thumbnail
        source={url}
        alt=""
        className={cn(
          "rounded-sm",
          page && "h-10 w-7 object-contain",
          illustration && "size-full rounded-none border-0",
        )}
      />
      {page && <span className="truncate text-xs font-medium">{title}</span>}
      <span
        aria-hidden="true"
        className={cn(
          "grid size-5 shrink-0 place-items-center text-muted-foreground group-hover:text-foreground",
          page ? "mr-0.5" : "absolute right-1.5 bottom-1.5 rounded-sm border bg-background/90",
        )}
      >
        <Maximize2 className="size-3" />
      </span>
    </DialogTrigger>
  );
}

function MessageImageGallery({
  draftKey,
  images,
  kind,
}: {
  draftKey: string;
  images: MessageImage[];
  kind: "attachments" | "illustrations";
}) {
  const [selected, setSelected] = useState(0);
  if (!images.length) return null;

  const last = images.length - 1;
  const index = Math.min(selected, last);
  const illustrations = kind === "illustrations";
  const { file, title } = images[index];
  function move(direction: -1 | 1) {
    setSelected((current) => clamp(Math.min(current, last) + direction, 0, last));
  }

  return (
    <Dialog>
      <ul
        aria-label={illustrations ? "Illustrations générées" : "Pièces jointes"}
        className={illustrations ? "grid grid-cols-2 gap-2" : "flex flex-wrap gap-1.5"}
      >
        {images.map((image, position) => (
          <li key={`${image.file}:${position}`} className="min-w-0 max-w-full">
            <MessageImageTrigger
              {...image}
              draftKey={draftKey}
              select={() => setSelected(position)}
            />
          </li>
        ))}
      </ul>
      <MessageImagePreview
        draftKey={draftKey}
        file={file}
        title={title}
        navigation={last > 0 ? { index, count: images.length, kind, move } : undefined}
      />
    </Dialog>
  );
}

export function MessageAttachments({ draftKey, turn }: { draftKey: string; turn: Turn }) {
  const images = turn.attachments.map<MessageImage>((file, index) => {
    const page = turn.referencePages?.find((reference) => reference.file === file);
    return {
      file,
      title: page?.name ?? `Image jointe ${index + 1}`,
      variant: page ? "page" : "attachment",
    };
  });
  return <MessageImageGallery draftKey={draftKey} images={images} kind="attachments" />;
}

export function GeneratedImages({ draftKey, outputs }: { draftKey: string; outputs: Turn["outputs"] }) {
  const images = outputs.map<MessageImage>((file, index) => ({
    file,
    title: `Illustration ${index + 1}`,
    variant: "illustration",
  }));
  return <MessageImageGallery draftKey={draftKey} images={images} kind="illustrations" />;
}
