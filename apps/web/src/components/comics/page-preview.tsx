import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { ComicPage } from "@/lib/comic/model";
import { ComicSurface } from "../studio/comic-surface";
import { IconButton } from "../studio/studio-controls";
import { ComicDialogContent } from "./comic-dialog";

export function PreviewDialog({ title, children }: { title: string; children: ReactNode }) {
  return (
    <ComicDialogContent
      title="Aperçu" description={title}
      className="h-[min(90dvh,950px)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden sm:max-w-[min(94vw,880px)]"
    >
      {children}
    </ComicDialogContent>
  );
}

const pageButton = "size-9 rounded-md border-2 border-(--site-ink) bg-card text-foreground shadow-[2px_2px_var(--site-shadow)] hover:bg-(--site-yellow) hover:text-(--site-ink)";

export function PagePreview({ pages, startPageId }: { pages: ComicPage[]; startPageId?: string }) {
  const [index, setIndex] = useState(() => Math.max(0, pages.findIndex((page) => page.id === startPageId)));
  const page = pages[index];
  return (
    <>
      <div className="comic-intro flex min-h-0 items-center justify-center p-3 sm:p-5">
        <ComicSurface
          page={page}
          label={`Aperçu · ${page.name}`}
          className="block h-auto max-h-full w-auto max-w-full object-contain shadow-[3px_4px_var(--site-shadow)] outline-2 outline-(--site-ink)"
        />
      </div>
      {pages.length > 1 && (
        <div className="flex items-center justify-center gap-4 px-3 py-3">
          <IconButton
            label="Page précédente"
            className={pageButton}
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            <ChevronLeft />
          </IconButton>
          <span role="status" className="min-w-16 text-center text-sm font-bold tabular-nums">
            Page {index + 1} sur {pages.length}
          </span>
          <IconButton
            label="Page suivante"
            className={pageButton}
            disabled={index >= pages.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            <ChevronRight />
          </IconButton>
        </div>
      )}
    </>
  );
}
