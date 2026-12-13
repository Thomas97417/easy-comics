import { useEffect, useRef, useState } from "react";
import { ImageOff, LoaderCircle, Maximize2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { FileId } from "@/lib/comic/agent/files";
import { cn } from "@/lib/utils";
import { Thumbnail, useSavedImage } from "./thumbnail";
import type { Turn } from "./types";

function MessageImage({
  draftKey,
  file,
  title,
  variant,
}: {
  draftKey: string;
  file: FileId;
  title: string;
  variant: "attachment" | "page" | "illustration";
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const { url, unavailable } = useSavedImage(draftKey, file, shouldLoad);
  const [brokenUrl, setBrokenUrl] = useState<string>();
  const failed = unavailable || (!!url && brokenUrl === url);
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
    <Dialog
      onOpenChange={(open) => {
        if (open) setShouldLoad(true);
      }}
    >
      <DialogTrigger
        ref={trigger}
        aria-label={openLabel}
        title={openLabel}
        className={cn(
          "group relative max-w-full rounded-md border text-left transition-colors enabled:cursor-zoom-in hover:border-brand/50",
          illustration
            ? "block aspect-[4/3] w-full overflow-hidden bg-muted"
            : "inline-flex items-center gap-2 bg-background/90 p-1 hover:bg-background",
        )}
      >
        <Thumbnail
          source={failed ? undefined : url}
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
      <DialogContent className="grid-cols-[minmax(0,1fr)] gap-0 overflow-hidden rounded-lg border p-0 shadow-xl ring-0 sm:max-w-5xl">
        <DialogTitle className="truncate border-b px-4 py-3.5 pr-14 text-sm font-semibold">
          {title}
        </DialogTitle>
        <div className="flex min-h-32 items-center justify-center bg-surround p-3 sm:p-4">
          {url && !failed ? (
            <img
              src={url}
              alt={title}
              decoding="async"
              className="block h-auto max-h-[calc(94dvh-5.5rem)] w-auto max-w-full object-contain"
              onError={() => setBrokenUrl(url)}
            />
          ) : (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              {failed ? (
                <><ImageOff aria-hidden="true" className="size-4" /> Image indisponible.</>
              ) : (
                <><LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> Chargement de l’image…</>
              )}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MessageAttachments({ draftKey, turn }: { draftKey: string; turn: Turn }) {
  if (!turn.attachments.length) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      {turn.attachments.map((file, index) => {
        const page = turn.referencePages?.find((reference) => reference.file === file);
        return (
          <MessageImage
            key={file}
            draftKey={draftKey}
            file={file}
            title={page?.name ?? `Image jointe ${index + 1}`}
            variant={page ? "page" : "attachment"}
          />
        );
      })}
    </div>
  );
}

export function GeneratedImages({ draftKey, outputs }: { draftKey: string; outputs: Turn["outputs"] }) {
  if (!outputs.length) return null;

  return (
    <ul aria-label="Illustrations générées" className="grid grid-cols-2 gap-2">
      {outputs.map((file, index) => (
        <li key={file} className="min-w-0">
          <MessageImage draftKey={draftKey} file={file} title={`Illustration ${index + 1}`} variant="illustration" />
        </li>
      ))}
    </ul>
  );
}
