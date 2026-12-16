import { useNavigate } from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { clamp } from "@/lib/comic/geometry";
import { chapterScrollEnd, type Publication } from "@/lib/comic/reader";
import { cn } from "@/lib/utils";
import { CommentDraftProvider } from "../publication-comments";
import { useChapterView } from "../use-chapter-view";
import { ReaderControls, TurnButton } from "./reader-controls";
import { EpisodeEnd, EpisodeProgress } from "./episode-controls";
import { ReaderHeader } from "./reader-header";
import { ReaderPage } from "./reader-page";
import { useReaderFullscreen } from "./use-reader-fullscreen";
import { useReaderInput } from "./use-reader-input";
import { useReaderPosition } from "./use-reader-position";
import { useReadingAccount, useReaderStorage, type ReadingAccount } from "./use-reader-storage";
import { useReadingProgress } from "./use-reading-progress";
import "./reader.css";

type ReaderProps = {
  publication: Publication;
  children?: ReactNode;
};

type ChapterProps = ReaderProps & Pick<ReturnType<typeof useReaderFullscreen>, "idle" | "fullscreen" | "toggleFullscreen"> & {
  account: ReadingAccount;
  openedChapter: RefObject<string | null>;
  openChapter: (id: string, fromEnd: boolean) => void;
  startAtEnd: boolean;
};

function ReaderChapter({
  publication, children, account, openedChapter, openChapter, startAtEnd, idle, fullscreen, toggleFullscreen,
}: ChapterProps) {
  const { _id, title, pages, previousChapter, nextChapter } = publication;
  const count = pages.length;
  const vertical = publication.webtoon;
  const reader = useRef<HTMLElement>(null);
  const [headerHidden, setHeaderHidden] = useState(false);
  const lastScrollTop = useRef(0);
  const trackView = useChapterView(_id);
  const { initial, mode, changeMode, persist } = useReaderStorage(publication, account, startAtEnd);
  const continuous = mode === "scroll";
  const { viewport, onScroll, goTo, restart, position, index, zoom, changeZoom, sharedScroll, details, detailsOrigin } =
    useReaderPosition(mode, count, fullscreen, startAtEnd, initial, vertical);
  useReadingProgress({
    persist, viewport, detailsOrigin, openedChapter, initial, publicationId: _id, index, mode, zoom, fullscreen,
    lastPage: publication.series && (vertical || position.last === count - 1) ? count - 1 : undefined,
  });

  // Le recentrage du zoom ne doit pas faire disparaître les commandes en cours d’utilisation.
  useLayoutEffect(() => {
    if (continuous && !vertical) lastScrollTop.current = viewport.current?.scrollTop ?? 0;
  }, [continuous, vertical, viewport, zoom]);

  // La résolution du compte remonte le chapitre après le défilement du routeur.
  useLayoutEffect(() => {
    if (!window.location.hash) return;
    const target = document.getElementById(window.location.hash.slice(1));
    if (target && viewport.current?.contains(target)) {
      if (target.closest(".reader-details")) details?.rememberPosition();
      target.scrollIntoView();
    }
  }, [viewport]);

  const previous = position.previous ?? previousChapter;
  const next = position.next ?? nextChapter;

  function updateHeader(view: HTMLDivElement) {
    // Ignorer le rebond en bout de chapitre et les petits mouvements du pavé tactile.
    const top = clamp(view.scrollTop, 0, view.scrollHeight - view.clientHeight);
    const delta = top - lastScrollTop.current;
    if (top > 0 && Math.abs(delta) < 12) return;
    lastScrollTop.current = top;
    // Laisser le lien de retour dégagé tant que les commentaires sont à l’écran.
    if (delta < 0 && (vertical || !continuous) && top > chapterScrollEnd(view)) return;
    setHeaderHidden(top > 80 && delta > 0);
  }

  function turn(direction: -1 | 1, byScreen = false) {
    const target = direction === -1 ? previous : next;
    if (vertical || byScreen) {
      viewport.current?.scrollBy({ top: direction * viewport.current.clientHeight * 0.85, behavior: "smooth" });
      return;
    }
    if (typeof target === "number") goTo(target);
    else if (target) openChapter(target._id, direction === -1);
  }

  const input = useReaderInput({ reader, scrollView: sharedScroll ? viewport : undefined, fullscreen, toggleFullscreen, turn, goTo, count, zoom, changeZoom });
  const start = continuous ? 0 : position.first;
  const end = continuous ? count : position.last + 1;
  const upcoming = pages[end];
  const ending = end === count && (
    <EpisodeEnd publication={publication} openChapter={openChapter} fullscreen={fullscreen} restart={restart} />
  );
  // La fin d’une BD reste hors de la zone mesurée pour le zoom et le marque-page.
  const belowPages = (
    <>
      {!vertical && ending}
      <div hidden={fullscreen}>{children}</div>
    </>
  );
  const chapter = (
    <section
      id={sharedScroll ? undefined : "haut-de-page"} ref={reader} aria-label="Lecteur de bande dessinée" tabIndex={-1}
      data-webtoon={vertical || undefined}
      data-reader-scroll={sharedScroll ? mode : undefined}
      data-header-hidden={(sharedScroll && headerHidden) || undefined}
      data-idle={idle || undefined}
      className={cn("comic-reader grid h-dvh grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] bg-background", fullscreen && "reader-fullscreen")}
    >
      {upcoming && <link rel="preload" as="image" href={typeof upcoming === "string" ? upcoming : upcoming.src} fetchPriority="low" />}
      <ReaderHeader
        publication={publication} mode={mode} fullscreen={fullscreen} toggleFullscreen={toggleFullscreen}
        changeMode={(value) => {
          if (value !== mode) changeZoom(100);
          changeMode(value);
        }}
      />
      <div className="reader-stage"
        data-navigation={!vertical && (count > 1 || previousChapter || nextChapter) ? "" : undefined}>
        <div
          ref={viewport} role="region" aria-label={vertical ? "Chapitre" : "Planches"} tabIndex={0}
          className={cn("reader-viewport focus-visible:outline-offset-[-2px]", zoom > 100 && "cursor-grab active:cursor-grabbing")}
          {...input}
          onTouchStart={vertical ? undefined : input.onTouchStart}
          onTouchEnd={vertical ? undefined : input.onTouchEnd}
          onClick={sharedScroll ? (event) => {
            if (event.target === event.currentTarget || (event.target instanceof Element && event.target.closest(".reader-sheets"))) {
              setHeaderHidden(false);
            }
          } : undefined}
          onScroll={(event) => {
            onScroll();
            if (sharedScroll) updateHeader(event.currentTarget);
          }}
        >
          <div id={sharedScroll ? "haut-de-page" : undefined} className="reader-sheets" data-mode={mode} style={{ "--scale": zoom / 100 } as CSSProperties}>
            {pages.slice(start, end).map((page, offset) => (
              <ReaderPage
                key={start + offset} page={page} title={title} index={start + offset}
                trackView={!continuous || offset === position.first ? trackView : undefined}
              />
            ))}
          </div>
          {vertical && <>{ending}<EpisodeProgress /></>}
          {sharedScroll && (
            <div className="reader-details sticky left-0 cursor-auto bg-background" hidden={fullscreen && (vertical || !ending)}>
              {belowPages}
            </div>
          )}
        </div>
        {!vertical && !details?.inDetails && <TurnButton side direction={-1} target={previous} turn={turn} />}
        {!vertical && !details?.inDetails && <TurnButton side direction={1} target={next} turn={turn} />}
      </div>
      {!vertical && <ReaderControls
        count={count} comments={publication.commentCount} details={details} position={position} goTo={goTo}
        previous={previous} next={next} turn={turn} zoom={zoom} changeZoom={changeZoom} fullscreen={fullscreen}
      />}
    </section>
  );
  return <CommentDraftProvider>{chapter}{!sharedScroll && belowPages}</CommentDraftProvider>;
}

export function ComicReader({ publication, children }: ReaderProps) {
  const navigate = useNavigate();
  const { reader, fullscreen, idle, toggleFullscreen } = useReaderFullscreen(publication._id);
  const account = useReadingAccount(publication.series?._id ?? publication._id);
  const session = account === undefined ? "loading" : account?.userId ?? "guest";
  const openedChapter = useRef<string>(null);
  const [lastPageOf, setLastPageOf] = useState<string>();

  function openChapter(publicationId: string, fromEnd: boolean) {
    setLastPageOf(fromEnd ? publicationId : undefined);
    void navigate({ to: "/publications/$publicationId", params: { publicationId } });
  }

  return (
    <main ref={reader}>
      <ReaderChapter
        key={`${publication._id}:${session}`} publication={publication} account={account}
        openChapter={openChapter} openedChapter={openedChapter}
        idle={idle} fullscreen={fullscreen} toggleFullscreen={toggleFullscreen} startAtEnd={lastPageOf === publication._id}
      >
        {children}
      </ReaderChapter>
    </main>
  );
}
