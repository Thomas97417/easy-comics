import { RotateCcw } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChapterEnd } from "@/components/comics/reader/episode-controls";
import { ReaderSheet } from "@/components/comics/reader/reader-page";
import { ReaderView } from "@/components/comics/reader/reader-view";
import { useReaderFullscreen } from "@/components/comics/reader/use-reader-fullscreen";
import { useReaderPosition } from "@/components/comics/reader/use-reader-position";
import { Button } from "@/components/ui/button";
import type { Comic, ComicPage } from "@/lib/comic/model";
import type { ReadingMode } from "@/lib/comic/reader";
import { ComicSurface } from "./comic-surface";

// En défilement, réserver la place de chaque planche sans garder tout le chapitre en mémoire vidéo.
function PreviewSurface({ page, gap, continuous }: { page: ComicPage; gap: number; continuous: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = frame.current;
    if (!continuous || !element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      root: element.closest(".reader-viewport"), rootMargin: "1000px 0px",
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [continuous]);

  return (
    <div ref={frame} className="size-full" style={{ backgroundColor: page.background }}>
      <div style={{ height: `${100 * page.height / (page.height + gap)}%` }}>
        {(!continuous || visible || typeof IntersectionObserver === "undefined") && (
          <ComicSurface page={page} className="block size-full" label={page.name} />
        )}
      </div>
    </div>
  );
}

type Props = { comic: Comic; startPageId: string; startSpread?: boolean; onClose: () => void };

export function StudioPreview({ comic, startPageId, startSpread, onClose }: Props) {
  const screen = useReaderFullscreen(startPageId);
  useLayoutEffect(() => {
    screen.reader.current?.querySelector<HTMLElement>(".reader-viewport")?.focus({ preventScroll: true });
  }, [screen.reader]);
  const [mode, changeMode] = useState<ReadingMode>(comic.webtoon ? "scroll" : startSpread && comic.pages.length > 1 ? "spread" : "page");
  const index = comic.webtoon ? 0 : Math.max(0, comic.pages.findIndex((page) => page.id === startPageId));
  const reading = useReaderPosition(mode, comic.pages.length, screen.fullscreen, false, { index, mode, zoom: 100 }, comic.webtoon, comic.firstPageAlone);
  return (
    <section ref={screen.reader} role="dialog" aria-label={"Aperçu de " + comic.title}
      className="studio-reader min-h-0 min-w-0 overflow-y-auto overscroll-contain"
      onKeyDown={event => {
        if (event.key !== "Escape" || event.defaultPrevented ||
          !event.currentTarget.contains(event.target as Node)) return;
        event.preventDefault();
        if (screen.fullscreen) screen.toggleFullscreen();
        else onClose();
      }}>
      <ReaderView
        onClosePreview={onClose} chapter={comic} reading={reading} mode={mode} changeMode={changeMode}
        fullscreen={screen.fullscreen} idle={screen.idle} toggleFullscreen={screen.toggleFullscreen}
        renderPage={(i, turn) => {
          const page = comic.pages[i];
          const gap = comic.webtoon ? page.gapAfter ?? 0 : 0;
          return (
            <ReaderSheet index={i} ratio={page.width / (page.height + gap)} turn={turn}>
              <PreviewSurface page={page} gap={gap} continuous={mode === "scroll"} />
            </ReaderSheet>
          );
        }}
        chapterEnd={
          <ChapterEnd>
            <div className="mt-6 flex justify-center gap-3">
              <Button variant="outline" className="h-11 rounded-md" onClick={reading.restart}>
                <RotateCcw aria-hidden="true" /> Relire
              </Button>
              <Button variant="brand" onClick={onClose} className="h-11 rounded-md">
                Revenir à l’atelier
              </Button>
            </div>
          </ChapterEnd>
        }
      />
    </section>
  );
}
