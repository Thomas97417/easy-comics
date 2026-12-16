import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { Publication } from "@/lib/comic/reader";
import { SeriesLike } from "../community-actions";
import { ReaderCommentsLink } from "./reader-comments-link";

export function EpisodeProgress() {
  const progress = useRef<HTMLProgressElement>(null);
  useLayoutEffect(() => {
    const bar = progress.current;
    const view = bar?.parentElement;
    const strip = view?.querySelector<HTMLElement>(".reader-sheets");
    if (!view || !bar || !strip) return;
    const update = () => {
      const range = strip.offsetTop + strip.clientHeight - view.clientHeight;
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
  }, []);
  return <progress ref={progress} aria-label="Progression dans le chapitre" max={1}
    className="pointer-events-none sticky bottom-0 left-0 z-10 block h-1 w-full appearance-none bg-muted accent-brand [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-brand" />;
}

export function EpisodeEnd({ publication, openChapter, fullscreen, restart }: {
  publication: Publication;
  openChapter: (id: string, fromEnd: boolean) => void;
  fullscreen: boolean;
  restart: () => void;
}) {
  const { series, nextChapter, previousChapter } = publication;
  return (
    <div id="fin-du-chapitre" className="mx-auto flex max-w-[34rem] scroll-mt-[40dvh] flex-col items-center gap-4 bg-background px-5 py-10 text-center">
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
        {!fullscreen && <ReaderCommentsLink count={publication.commentCount} webtoon />}
      </div>
    </div>
  );
}
