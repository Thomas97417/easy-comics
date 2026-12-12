import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { comicButton } from "./comic-layout";

type ReaderImage = { src: string; alt: string; width?: number; height?: number };

export function ComicReader({ title, pages }: { title: string; pages: (string | ReaderImage | null)[] }) {
  const [index, setIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());
  const page = pages[index];
  const image: ReaderImage | null = typeof page === "string" ? { src: page, alt: `${title}, page ${index + 1}` } : page;
  return (
    <section aria-label="Lecteur de bande dessinée" className="overflow-hidden rounded-lg border-2 border-(--site-ink) bg-card shadow-[4px_4px_var(--site-shadow)]">
      <div className="grid min-h-56 place-items-center bg-muted/75 p-2 sm:p-5">
        {image && !failedImages.has(image.src) ? (
          <img
            key={image.src}
            {...image}
            decoding="async"
            className="block h-auto max-h-[82svh] max-w-full rounded-sm object-contain drop-shadow-md"
            onError={() => setFailedImages((previous) => new Set([...previous, image.src]))}
          />
        ) : (
          <div className="grid justify-items-center gap-2 p-6 text-center text-sm text-muted-foreground">
            <ImageOff className="size-6" aria-hidden="true" /> Cette page est indisponible.
            {image?.alt && <p>{image.alt}</p>}
          </div>
        )}
      </div>
      {pages.length > 1 && <nav aria-label="Pages de la publication" className="flex items-center justify-between gap-2 border-t p-2.5 sm:p-3">
        <Button
          type="button" variant="outline" aria-label="Page précédente" disabled={index === 0}
          className={cn(comicButton, "px-2.5 sm:px-3.5")} onClick={() => setIndex(index - 1)}
        >
          <ChevronLeft className="size-4" aria-hidden="true" /> <span className="hidden sm:inline">Précédente</span>
        </Button>
        <span role="status" className="text-center text-sm font-bold tabular-nums">Page {index + 1} sur {pages.length}</span>
        <Button
          type="button" variant="outline" aria-label="Page suivante" disabled={index >= pages.length - 1}
          className={cn(comicButton, "px-2.5 sm:px-3.5")} onClick={() => setIndex(index + 1)}
        >
          <span className="hidden sm:inline">Suivante</span> <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </nav>}
    </section>
  );
}
