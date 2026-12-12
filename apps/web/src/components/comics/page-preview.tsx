import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { ComicPage } from "@/lib/comic/model";
import { ComicSurface } from "../studio/comic-surface";
import { IconButton } from "../studio/studio-controls";

export function PagePreview({ pages, startPageId }: { pages: ComicPage[]; startPageId?: string }) {
  const [index, setIndex] = useState(() => Math.max(0, pages.findIndex((page) => page.id === startPageId)));
  const page = pages[index];
  return (
    <>
      <div className="flex min-h-0 items-center justify-center bg-muted p-3 sm:p-5">
        <ComicSurface
          page={page}
          label={`Aperçu · ${page.name}`}
          className="studio-paper block h-auto max-h-full w-auto max-w-full object-contain"
        />
      </div>
      <div className="flex items-center justify-center gap-3 border-t px-3 py-2">
        <IconButton
          label="Page précédente"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          <ChevronLeft />
        </IconButton>
        <span role="status" className="min-w-16 text-center text-xs tabular-nums text-muted-foreground">
          {index + 1} / {pages.length}
        </span>
        <IconButton
          label="Page suivante"
          disabled={index >= pages.length - 1}
          onClick={() => setIndex(index + 1)}
        >
          <ChevronRight />
        </IconButton>
      </div>
    </>
  );
}
