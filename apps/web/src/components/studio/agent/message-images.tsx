import { useEffect, useRef, useState } from "react";
import { Maximize2 } from "lucide-react";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import type { FileId } from "@/lib/comic/agent/files";
import { clamp } from "@/lib/comic/geometry";
import { cn } from "@/lib/utils";
import { MessageImagePreview } from "./message-image-preview";
import { Thumbnail, useSavedImage } from "./thumbnail";
import type { Turn } from "./types";

function MessageImageTrigger({
  draftKey,
  file,
  title,
  variant,
  select,
}: {
  draftKey: string;
  file: FileId;
  title: string;
  variant: "attachment" | "page" | "illustration";
  select?: () => void;
}) {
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

export function MessageAttachments({ draftKey, turn }: { draftKey: string; turn: Turn }) {
  if (!turn.attachments.length) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      {turn.attachments.map((file, index) => {
        const page = turn.referencePages?.find((reference) => reference.file === file);
        const title = page?.name ?? `Image jointe ${index + 1}`;
        return (
          <Dialog key={file}>
            <MessageImageTrigger draftKey={draftKey} file={file} title={title} variant={page ? "page" : "attachment"} />
            <MessageImagePreview draftKey={draftKey} file={file} title={title} />
          </Dialog>
        );
      })}
    </div>
  );
}

export function GeneratedImages({ draftKey, outputs }: { draftKey: string; outputs: Turn["outputs"] }) {
  const [selected, setSelected] = useState(0);
  if (!outputs.length) return null;

  const last = outputs.length - 1;
  const index = Math.min(selected, last);
  function move(direction: -1 | 1) {
    setSelected((current) => clamp(Math.min(current, last) + direction, 0, last));
  }

  return (
    <Dialog>
      <ul aria-label="Illustrations générées" className="grid grid-cols-2 gap-2">
        {outputs.map((file, position) => (
          <li key={file} className="min-w-0">
            <MessageImageTrigger
              draftKey={draftKey}
              file={file}
              title={`Illustration ${position + 1}`}
              variant="illustration"
              select={() => setSelected(position)}
            />
          </li>
        ))}
      </ul>
      <MessageImagePreview
        draftKey={draftKey}
        file={outputs[index]}
        title={`Illustration ${index + 1}`}
        navigation={last > 0 ? { index, count: outputs.length, move } : undefined}
      />
    </Dialog>
  );
}
