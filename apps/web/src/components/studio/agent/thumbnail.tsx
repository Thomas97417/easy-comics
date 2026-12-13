import { useEffect, useState } from "react";
import { ImageIcon } from "lucide-react";
import { useObjectUrl } from "@/hooks/use-object-url";
import { fetchImage, type FileId } from "@/lib/comic/agent/files";
import { cn } from "@/lib/utils";

export function Thumbnail({
  source,
  alt,
  className,
}: {
  source?: string | Blob;
  alt: string;
  className?: string;
}) {
  const url = useObjectUrl(source);
  return url ? (
    <img src={url} alt={alt} className={cn("size-11 shrink-0 rounded-md border object-cover", className)} />
  ) : (
    <span
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={!alt}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-md border bg-muted text-muted-foreground",
        className,
      )}
    >
      <ImageIcon aria-hidden="true" className="size-4" />
    </span>
  );
}

export function SavedImage({
  draftKey,
  file,
  alt,
  className,
}: {
  draftKey: string;
  file: FileId;
  alt: string;
  className?: string;
}) {
  const [blob, setBlob] = useState<Blob>();
  useEffect(() => {
    const controller = new AbortController();
    setBlob(undefined);
    void fetchImage(draftKey, file, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setBlob(result);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [draftKey, file]);
  return <Thumbnail source={blob} alt={alt} className={className} />;
}
