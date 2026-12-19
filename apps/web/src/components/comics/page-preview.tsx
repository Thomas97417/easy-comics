import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { ComicPage } from "@/lib/comic/model";
import { SequenceStrip } from "../studio/sequence-strip";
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

const pageButton = "size-10 rounded-md border text-foreground";

export function PagePreview({ pages, webtoon }: { pages: ComicPage[]; webtoon?: boolean }) {
  const [index, setIndex] = useState(0);
  const page = pages[index];
  if (webtoon) return (
    <div className="flex min-h-0 items-center justify-center bg-surround [container-type:size] sm:p-3">
      <div data-sequence-viewport="" role="region" aria-label="Aperçu mobile" tabIndex={0}
        className="aspect-[9/19.5] w-[min(100cqw,46.15cqh,390px)] overflow-y-auto overscroll-contain shadow-xl [scrollbar-width:none] sm:rounded-2xl sm:border-4 sm:border-foreground">
        <SequenceStrip pages={pages} />
      </div>
    </div>
  );
  return (
    <>
      <div className="flex min-h-0 items-center justify-center bg-surround p-3 sm:p-5">
        <ComicSurface
          page={page}
          label={`Aperçu · ${page.name}`}
          className="block h-auto max-h-full w-auto max-w-full object-contain shadow-md"
        />
      </div>
      <PageNavigation index={index} count={pages.length} setIndex={setIndex} />
    </>
  );
}

type NavigationProps = { index: number; count: number; setIndex: (index: number) => void };

export function PageNavigation({ index, count, setIndex }: NavigationProps) {
  if (count < 2) return null;
  return (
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
        Page {index + 1} sur {count}
      </span>
      <IconButton
        label="Page suivante"
        className={pageButton}
        disabled={index >= count - 1}
        onClick={() => setIndex(index + 1)}
      >
        <ChevronRight />
      </IconButton>
    </div>
  );
}
