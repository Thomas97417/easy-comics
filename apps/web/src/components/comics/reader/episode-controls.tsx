import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import type { Publication } from "@/lib/comic/reader";
import { SeriesLike } from "../community-actions";
import { ReaderCommentsLink } from "./reader-comments-link";

export function EpisodeProgress({ viewport }: { viewport: RefObject<HTMLDivElement | null> }) {
  const progress = useRef<HTMLProgressElement>(null);
  useLayoutEffect(() => {
    const view = viewport.current;
    const bar = progress.current;
    const strip = view?.firstElementChild;
    if (!view || !bar || !strip) return;
    const update = () => {
      const range = (strip as HTMLElement).offsetTop + strip.clientHeight - view.clientHeight;
      bar.value = range <= 0 ? 1 : Math.min(1, view.scrollTop / range);
    };
    update();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(view);
    observer?.observe(strip);
    view.addEventListener("scroll", update);
    return () => {
      observer?.disconnect();
      view.removeEventListener("scroll", update);
    };
  }, [viewport]);
  return <progress ref={progress} aria-label="Progression dans le chapitre" max={1}
    className="pointer-events-none bottom-0 z-10 h-1 w-full appearance-none bg-muted accent-brand [.reader-fullscreen_&]:absolute [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-brand" />;
}

export function EpisodeEnd({ publication, openChapter, fullscreen, restart }: {
  publication: Publication;
  openChapter: (id: string, fromEnd: boolean) => void;
  fullscreen: boolean;
  restart: () => void;
}) {
  const { series, nextChapter, previousChapter } = publication;
  return (
    <div className="mx-auto flex max-w-[34rem] flex-col items-center gap-4 bg-background px-5 py-10 text-center">
      <h2 className="comic-type text-3xl">Fin du chapitre {series?.chapter}</h2>
      {nextChapter && <Button variant="brand" onClick={() => openChapter(nextChapter._id, false)}>
        Lire le chapitre suivant <ArrowRight />
      </Button>}
      {series && series.follows !== undefined && !publication.viewer?.own && (
        <SeriesLike seriesId={series._id} liked={!!publication.viewer?.followedSeries} count={series.follows} />
      )}
      <div className="flex flex-wrap items-center justify-center gap-4 text-sm">
        <Button variant="link" onClick={restart}>Relire le chapitre</Button>
        {previousChapter && <Button variant="link" onClick={() => openChapter(previousChapter._id, false)}>Chapitre précédent</Button>}
        {series && <Link className="font-semibold text-primary hover:underline" to="/series/$seriesId" params={{ seriesId: series._id }}>
          Voir la série
        </Link>}
        {!fullscreen && <ReaderCommentsLink count={publication.commentCount} />}
      </div>
    </div>
  );
}
