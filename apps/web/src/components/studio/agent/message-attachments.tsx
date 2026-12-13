import { useState } from "react";
import { ImageOff, LoaderCircle, Maximize2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { FileId } from "@/lib/comic/agent/files";
import { cn } from "@/lib/utils";
import { Thumbnail, useSavedImage } from "./thumbnail";
import type { Turn } from "./types";

function MessageAttachment({
  draftKey,
  file,
  index,
  pageName,
}: {
  draftKey: string;
  file: FileId;
  index: number;
  pageName?: string;
}) {
  const { url, unavailable } = useSavedImage(draftKey, file);
  const [brokenUrl, setBrokenUrl] = useState<string>();
  const failed = unavailable || (!!url && brokenUrl === url);
  const title = pageName ?? `Image jointe ${index + 1}`;
  const openLabel = `Agrandir « ${title} »`;

  return (
    <Dialog>
      <DialogTrigger
        aria-label={openLabel}
        title={openLabel}
        className="group relative inline-flex max-w-full items-center gap-2 rounded-md border bg-background/90 p-1 text-left transition-colors enabled:cursor-zoom-in hover:border-brand/50 hover:bg-background"
      >
        <Thumbnail
          source={failed ? undefined : url}
          alt=""
          className={cn("rounded-sm", pageName && "h-10 w-7 object-contain")}
        />
        {pageName && <span className="truncate text-xs font-medium">{pageName}</span>}
        <span
          aria-hidden="true"
          className={cn(
            "grid size-5 shrink-0 place-items-center text-muted-foreground group-hover:text-foreground",
            pageName ? "mr-0.5" : "absolute right-1.5 bottom-1.5 rounded-sm border bg-background/90",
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
      {turn.attachments.map((file, index) => (
        <MessageAttachment
          key={file}
          draftKey={draftKey}
          file={file}
          index={index}
          pageName={turn.referencePages?.find((reference) => reference.file === file)?.name}
        />
      ))}
    </div>
  );
}
