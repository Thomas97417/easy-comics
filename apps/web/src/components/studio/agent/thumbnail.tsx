import { useEffect, useState } from "react";
import { ImageIcon } from "lucide-react";
import { useObjectUrl } from "@/hooks/use-object-url";
import { fetchImage, type FileId } from "@/lib/comic/agent/files";

export function Thumbnail({ source, alt }: { source?: string | Blob; alt: string }) {
  const url = useObjectUrl(source);
  return url ? (
    <img src={url} alt={alt} className="size-12 rounded-lg border object-cover" />
  ) : (
    <span
      aria-label={alt}
      className="grid size-12 place-items-center rounded-lg border bg-muted text-muted-foreground"
    >
      <ImageIcon className="size-4" />
    </span>
  );
}

export function SavedImage({ draftKey, file, alt }: { draftKey: string; file: FileId; alt: string }) {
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
  return <Thumbnail source={blob} alt={alt} />;
}
