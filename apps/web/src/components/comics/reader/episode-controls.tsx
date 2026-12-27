import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, BookOpen, RotateCcw } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { Publication } from "@/lib/comic/reader";
import { cn } from "@/lib/utils";
import { SeriesActions } from "../community-actions";
import { LibraryButton } from "../library/library-button";
import { EpisodeList } from "./episode-list";
import { ChapterCommentsButton, ReaderCommentsLink } from "./reader-comments-link";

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

const chapterButton = cn(
  "comic-type h-12 min-w-0 flex-1 gap-2 rounded-md px-2 text-lg [&>svg]:size-[18px]",
  "max-[460px]:gap-1.5 max-[460px]:text-base max-[460px]:[&>svg]:size-4",
  "max-[360px]:gap-1 max-[360px]:px-1 max-[360px]:text-sm",
);
const primaryButton = cn(chapterButton, "bg-brand text-brand-foreground hover:bg-[#ff603c]");
const secondaryButton = "inline-flex h-10 items-center gap-1.5 rounded-md px-2 text-[13px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground";

export function ChapterEnd({ chapter, children }: { chapter?: number; children: ReactNode }) {
  return (
    <div id="fin-du-chapitre" className="mx-auto max-w-[34rem] scroll-mt-[40dvh] bg-background px-4 py-8 text-center sm:px-7 sm:py-10">
      <h2 className="comic-type flex items-center justify-center gap-4 text-3xl before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border sm:text-4xl">
        <span>{chapter ? `Fin du chapitre ${chapter}` : "Fin de la lecture"}<span aria-hidden="true" className="text-brand">.</span></span>
      </h2>
      {children}
    </div>
  );
}

export function EpisodeEnd({ publication, openChapter, fullscreen, restart }: {
  publication: Publication;
  openChapter: (id: string, fromEnd: boolean) => void;
  fullscreen: boolean;
  restart: () => void;
}) {
  const { series, nextChapter, previousChapter, viewer, commentCount, webtoon } = publication;
  const multiple = previousChapter || nextChapter;
  const actions = series?.likeCount !== undefined && !viewer?.own && (
    <div role="group" aria-label={`Série « ${series.title} »`} className="flex w-full flex-wrap items-center justify-center gap-2">
      <p className="mb-1 line-clamp-2 w-full text-sm font-semibold wrap-anywhere">
        <span className="text-muted-foreground">Série · </span>{series.title}
      </p>
      <SeriesActions seriesId={series._id} liked={!!viewer?.likedSeries} following={!!viewer?.followedSeries} count={series.likeCount} />
      <LibraryButton seriesId={series._id} title={series.title} compact />
    </div>
  );
  return (
    <ChapterEnd chapter={series ? series.chapter ?? 1 : undefined}>
      {previousChapter && !nextChapter && <p className="mt-2 text-sm text-muted-foreground">Dernier chapitre disponible</p>}
      {series && multiple && (
        <nav aria-label="Navigation entre les chapitres" className="mt-6 flex gap-2 sm:gap-3">
          {previousChapter && (
            <Button variant="outline" aria-label="Chapitre précédent" title={previousChapter.title}
              onClick={() => openChapter(previousChapter._id, false)} className={chapterButton}>
              <ArrowLeft aria-hidden="true" /> Précédent
            </Button>
          )}
          <EpisodeList series={series} currentId={publication._id} primary={!nextChapter} className={nextChapter ? chapterButton : primaryButton} />
          {nextChapter && (
            <Button aria-label="Lire le chapitre suivant" title={nextChapter.title}
              onClick={() => openChapter(nextChapter._id, false)} className={primaryButton}>
              Suivant <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </nav>
      )}
      <div className={cn("flex items-center justify-center gap-2", multiple ? "mt-2" : "mt-6")}>
        <Button variant={multiple ? "ghost" : "outline"} onClick={restart}
          className={multiple ? secondaryButton : chapterButton}>
          <RotateCcw aria-hidden="true" /> {series ? "Relire le chapitre" : "Relire"}
        </Button>
        {series && <>
          {multiple && <span aria-hidden="true" className="h-4 w-px bg-border" />}
          <Link className={multiple ? secondaryButton : cn("inline-flex items-center justify-center", primaryButton)}
            to="/series/$seriesId" params={{ seriesId: series._id }}>
            <BookOpen aria-hidden="true" className="size-4" /> Voir la série
          </Link>
        </>}
      </div>
      {(actions || !fullscreen) && (
        <div className="mt-4 flex min-h-16 flex-wrap items-center justify-center gap-3 border-t pt-5">
          {actions}
          {!fullscreen && (webtoon
            ? <ReaderCommentsLink count={commentCount} webtoon />
            : <ChapterCommentsButton count={commentCount} label="Voir les commentaires du chapitre" />)}
        </div>
      )}
    </ChapterEnd>
  );
}
