import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { ChevronLeft, ChevronRight, ImageOff, Maximize2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { comicButton } from "./comic-layout";
import { useChapterView } from "./use-chapter-view";

type ReaderImage = { src: string; alt: string; width?: number; height?: number };

type ReaderProps = {
  publicationId: Id<"publications">;
  title: string;
  pages: (string | ReaderImage | null)[];
  actions?: ReactNode;
};

export function ComicReader({ publicationId, title, pages, actions }: ReaderProps) {
  const [index, setIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());
  const trackView = useChapterView(publicationId);
  const page = pages[index];
  const image: ReaderImage | null = typeof page === "string" ? { src: page, alt: `${title}, page ${index + 1}` } : page;
  const available = image && !failedImages.has(image.src);
  const art = available ? (
    <img
      key={image.src}
      ref={trackView}
      {...image}
      fetchPriority="high"
      decoding="async"
      className="block h-auto max-w-full object-contain shadow-md"
      onError={() => setFailedImages((previous) => new Set([...previous, image.src]))}
    />
  ) : (
    <div className="grid justify-items-center gap-2 p-6 text-center text-sm text-muted-foreground">
      <ImageOff className="size-6" aria-hidden="true" /> Cette page est indisponible.
      {image?.alt && <p>{image.alt}</p>}
    </div>
  );

  const navigation = pages.length > 1 && (
    <nav aria-label="Pages de la publication" className="flex items-center justify-between gap-2 border-t p-2.5 sm:p-3">
      <Button
        type="button" variant="outline" aria-label="Page précédente" disabled={index === 0}
        className={cn(comicButton, "px-2.5 sm:px-3.5")} onClick={() => setIndex(index - 1)}
      >
        <ChevronLeft className="size-4" aria-hidden="true" /> <span className="hidden sm:inline">Précédente</span>
      </Button>
      <span role="status" className="text-center text-sm font-medium tabular-nums">Page {index + 1} sur {pages.length}</span>
      <Button
        type="button" variant="outline" aria-label="Page suivante" disabled={index >= pages.length - 1}
        className={cn(comicButton, "px-2.5 sm:px-3.5")} onClick={() => setIndex(index + 1)}
      >
        <span className="hidden sm:inline">Suivante</span> <ChevronRight className="size-4" aria-hidden="true" />
      </Button>
    </nav>
  );

  return (
    <section aria-label="Lecteur de bande dessinée">
      <Dialog>
        <div className="mb-4 flex flex-wrap items-center gap-2 sm:mb-6">
          {actions}
          {available && (
            <DialogTrigger
              aria-label="Agrandir la planche" title="Agrandir la planche"
              render={<Button type="button" variant="outline" className={cn(comicButton, "ml-auto px-3")} />}
            >
              <Maximize2 aria-hidden="true" />
              <span className="hidden sm:inline">Agrandir</span>
            </DialogTrigger>
          )}
        </div>
        <div className="overflow-hidden rounded-md border">
          <div className="grid min-h-56 place-items-center bg-surround sm:p-5 [&>img]:max-h-[82svh]">{art}</div>
          {navigation}
        </div>
        <DialogContent className="h-dvh max-w-full grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] gap-0 border-none p-0 ring-0 sm:max-w-full [&>[data-slot=dialog-close]]:size-9">
          <DialogTitle className="truncate py-4 pr-16 pl-5 text-base font-semibold">{title}</DialogTitle>
          <div
            key={index}
            tabIndex={0} role="region" aria-label="Planche agrandie"
            className="grid min-h-0 place-items-center overflow-y-auto overscroll-contain bg-surround sm:py-5 [&>img]:w-full [&>img]:max-w-5xl"
          >
            {art}
          </div>
          {navigation}
        </DialogContent>
      </Dialog>
    </section>
  );
}
