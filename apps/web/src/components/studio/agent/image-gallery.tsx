import { useEffect, useRef, useState, type ReactNode } from "react";
import { FileText, Maximize2, X } from "lucide-react";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { clamp } from "@/lib/comic/geometry";
import { cn } from "@/lib/utils";
import { IconButton } from "../studio-controls";
import { MessageImagePreview } from "./message-image-preview";
import type { ImageGalleryKind, ImagePreviewSource } from "./message-image-preview";
import { SavedImage, Thumbnail } from "./thumbnail";

export type ImageGalleryItem = {
  id: string;
  source: ImagePreviewSource;
  title: string;
  variant: "attachment" | "page" | "illustration";
};

function MessageImageTrigger({
  image,
  select,
  removable,
}: {
  image: ImageGalleryItem;
  select: () => void;
  removable: boolean;
}) {
  const { source, title, variant } = image;
  const saved = source.kind === "saved";
  const trigger = useRef<HTMLButtonElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const page = variant === "page";
  const illustration = variant === "illustration";
  const openLabel = `Agrandir « ${title} »`;

  useEffect(() => {
    if (!saved || shouldLoad || !trigger.current) return;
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
  }, [saved, shouldLoad]);

  const thumbnailClass = cn(
    "rounded-sm",
    page && "h-10 w-7 object-contain",
    illustration && "size-full rounded-none border-0",
  );
  return (
    <DialogTrigger
      ref={trigger}
      type="button"
      aria-label={openLabel}
      title={openLabel}
      onClick={select}
      className={cn(
        "group relative max-w-full rounded-md border text-left transition-colors enabled:cursor-zoom-in hover:border-brand/50",
        illustration
          ? "block size-full overflow-hidden bg-muted"
          : "inline-flex items-center gap-2 bg-background/90 p-1 hover:bg-background",
        removable && "min-w-0 border-transparent bg-transparent hover:bg-accent",
      )}
    >
      {source.kind === "saved" ? (
        <SavedImage draftKey={source.draftKey} file={source.file} alt="" className={thumbnailClass} enabled={shouldLoad} />
      ) : source.kind === "image" ? (
        <Thumbnail source={source.file} alt="" className={thumbnailClass} />
      ) : (
        <FileText aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      )}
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

export function ImageGallery({
  images,
  kind,
  pending,
  className,
  remove,
  busy,
}: {
  images: ImageGalleryItem[];
  kind: ImageGalleryKind;
  pending?: ReactNode;
  className?: string;
  remove?: (index: number) => void;
  busy?: boolean;
}) {
  const [selected, setSelected] = useState(0);
  if (!images.length && !pending) return null;

  const last = images.length - 1;
  const index = Math.min(selected, last);
  const illustrations = kind === "illustrations";
  const preview = images[index];
  function move(direction: -1 | 1) {
    setSelected((current) => clamp(Math.min(current, last) + direction, 0, last));
  }

  return (
    <Dialog>
      <ul
        aria-label={illustrations ? "Illustrations générées" : "Pièces jointes"}
        data-draft-images={!!remove || undefined}
        className={cn(illustrations ? "grid grid-cols-2 gap-2 *:aspect-[4/3] *:w-full" : "flex flex-wrap gap-1.5", className)}
      >
        {images.map((image, position) => (
          <li
            key={image.id}
            className={cn(
              "min-w-0 max-w-full",
              remove && "flex items-center rounded-md border bg-muted/50 pr-0.5",
            )}
          >
            <MessageImageTrigger
              image={image}
              select={() => setSelected(position)}
              removable={!!remove}
            />
            {remove && (
              <IconButton
                label={image.variant === "page" ? `Retirer la page « ${image.title} »` : `Retirer ${image.title}`}
                className="size-6 shrink-0"
                disabled={busy}
                onClick={() => remove(position)}
              >
                <X aria-hidden="true" className="size-3.5" />
              </IconButton>
            )}
          </li>
        ))}
        {pending && <li className="min-w-0">{pending}</li>}
      </ul>
      {preview && (
        <MessageImagePreview
          source={preview.source}
          title={preview.title}
          navigation={last > 0 ? { index, count: images.length, kind, move } : undefined}
        />
      )}
    </Dialog>
  );
}
