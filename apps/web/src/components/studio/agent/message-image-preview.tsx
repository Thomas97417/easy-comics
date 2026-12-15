import { ChevronLeft, ChevronRight, ImageOff, LoaderCircle } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useObjectUrl } from "@/hooks/use-object-url";
import type { FileId } from "@/lib/comic/agent/files";
import { cn } from "@/lib/utils";
import { ComicSurface } from "../comic-surface";
import { IconButton } from "../studio-controls";
import { useSavedImage } from "./thumbnail";
import type { ComposerAttachment } from "./types";

export type ImageGalleryKind = "attachments" | "illustrations";
export type ImagePreviewSource =
  | { kind: "image"; file: Blob | string }
  | Extract<ComposerAttachment, { kind: "page" }>
  | { kind: "saved"; draftKey: string; file: FileId };
type Navigation = {
  index: number;
  count: number;
  kind: ImageGalleryKind;
  move: (direction: -1 | 1) => void;
};
const navigationButton = "size-10 border text-foreground aria-disabled:cursor-default aria-disabled:opacity-40";
const previewMedia = "block h-auto w-auto max-w-full object-contain";

function PreviewPicture({
  source,
  title,
  unavailable,
}: {
  source?: string | Blob;
  title: string;
  unavailable?: boolean;
}) {
  const url = useObjectUrl(source);
  const [brokenUrl, setBrokenUrl] = useState<string>();
  const failed = unavailable || (!!url && brokenUrl === url);

  if (url && !failed) {
    return (
      <img
        src={url}
        alt={title}
        decoding="async"
        className={previewMedia}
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

function SavedPreviewPicture({ draftKey, file, title }: { draftKey: string; file: FileId; title: string }) {
  const { url, unavailable } = useSavedImage(draftKey, file);
  return <PreviewPicture source={url} title={title} unavailable={unavailable} />;
}

function PreviewMedia({ source, title }: { source: ImagePreviewSource; title: string }) {
  if (source.kind === "page")
    return <ComicSurface page={source.page} label={title} className={previewMedia} />;
  if (source.kind === "image") return <PreviewPicture source={source.file} title={title} />;
  return <SavedPreviewPicture draftKey={source.draftKey} file={source.file} title={title} />;
}

export function MessageImagePreview({
  source,
  title,
  navigation,
}: {
  source: ImagePreviewSource;
  title: string;
  navigation?: Navigation;
}) {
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
        {title}
      </DialogTitle>
      <div
        className={cn(
          "flex items-center justify-center bg-surround p-3 sm:p-4",
          navigation
            ? "min-h-0 overflow-hidden *:max-h-full"
            : "min-h-32 *:max-h-[calc(94dvh-5.5rem)]",
        )}
      >
        <PreviewMedia source={source} title={title} />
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
