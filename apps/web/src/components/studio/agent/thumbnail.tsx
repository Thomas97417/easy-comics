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

export function useSavedImage(draftKey: string, file: FileId, enabled = true) {
  const [result, setResult] = useState<{ draftKey: string; file: FileId; blob: Blob | null }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void fetchImage(draftKey, file, controller.signal)
      .catch(() => null)
      .then((blob) => {
        if (!controller.signal.aborted) setResult({ draftKey, file, blob });
      });
    return () => controller.abort();
  }, [draftKey, file, enabled]);

  const blob = result?.draftKey === draftKey && result.file === file ? result.blob : undefined;
  return { url: useObjectUrl(blob ?? undefined), unavailable: blob === null };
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
  const { url } = useSavedImage(draftKey, file);
  return <Thumbnail source={url} alt={alt} className={className} />;
}
