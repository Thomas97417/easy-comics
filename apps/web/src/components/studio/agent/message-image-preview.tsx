import { ChevronLeft, ChevronRight, ImageOff, LoaderCircle } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { FileId } from "@/lib/comic/agent/files";
import { cn } from "@/lib/utils";
import { IconButton } from "../studio-controls";
import { useSavedImage } from "./thumbnail";

type ImageProps = { draftKey: string; file: FileId; title: string };
type Navigation = {
  index: number;
  count: number;
  kind: "attachments" | "illustrations";
  move: (direction: -1 | 1) => void;
};
const navigationButton = "size-10 border text-foreground aria-disabled:cursor-default aria-disabled:opacity-40";

function PreviewImage({ draftKey, file, title }: ImageProps) {
  const { url, unavailable } = useSavedImage(draftKey, file);
  const [brokenUrl, setBrokenUrl] = useState<string>();
  const failed = unavailable || (!!url && brokenUrl === url);

  if (url && !failed) {
    return (
      <img
        src={url}
        alt={title}
        decoding="async"
        className="block h-auto w-auto max-w-full object-contain"
        onError={() => setBrokenUrl(url)}
      />
    );
  }

  return (
    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      {failed ? (
        <><ImageOff aria-hidden="true" className="size-4" /> Image indisponible.</>
      ) : (
        <><LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> Chargement de l’image…</>
      )}
    </p>
  );
}

export function MessageImagePreview({ navigation, ...image }: ImageProps & { navigation?: Navigation }) {
  const attachments = navigation?.kind === "attachments";
  const itemLabel = attachments ? "Pièce jointe" : "Illustration";

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (
      !navigation || event.defaultPrevented || event.nativeEvent.isComposing ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
    )
      return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    navigation.move(event.key === "ArrowLeft" ? -1 : 1);
  }

  return (
    <DialogContent
      className={cn(
        "grid-cols-[minmax(0,1fr)] gap-0 overflow-hidden rounded-lg border p-0 shadow-xl ring-0 sm:max-w-5xl",
        navigation && "h-[94dvh] grid-rows-[auto_minmax(0,1fr)_auto]",
      )}
      onKeyDownCapture={navigate}
    >
      <DialogTitle className="truncate border-b px-4 py-3.5 pr-14 text-sm font-semibold">
        {image.title}
      </DialogTitle>
      <div
        className={cn(
          "flex items-center justify-center bg-surround p-3 sm:p-4",
          navigation ? "min-h-0 overflow-hidden [&>img]:max-h-full" : "min-h-32 [&>img]:max-h-[calc(94dvh-5.5rem)]",
        )}
      >
        <PreviewImage {...image} />
      </div>
      {navigation && (
        <nav
          aria-label={attachments ? "Parcourir les pièces jointes" : "Parcourir les illustrations"}
          className="flex items-center justify-center gap-4 border-t px-3 py-1.5"
        >
          <IconButton
            label={itemLabel + " précédente"}
            aria-keyshortcuts="ArrowLeft"
            className={navigationButton}
            disabled={navigation.index === 0}
            focusableWhenDisabled
            onClick={() => navigation.move(-1)}
          >
            <ChevronLeft aria-hidden="true" />
          </IconButton>
          <span role="status" className="min-w-16 text-center text-xs text-muted-foreground tabular-nums">
            {navigation.index + 1} sur {navigation.count}
          </span>
          <IconButton
            label={itemLabel + " suivante"}
            aria-keyshortcuts="ArrowRight"
            className={navigationButton}
            disabled={navigation.index === navigation.count - 1}
            focusableWhenDisabled
            onClick={() => navigation.move(1)}
          >
            <ChevronRight aria-hidden="true" />
          </IconButton>
        </nav>
      )}
    </DialogContent>
  );
}
