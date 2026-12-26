import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { clamp } from "@/lib/comic/geometry";
import type { Comic } from "@/lib/comic/model";
import { chapterScrollEnd, isReaderPageTarget, type Publication, type ReadingMode } from "@/lib/comic/reader";
import { cn } from "@/lib/utils";
import { EpisodeProgress } from "./episode-controls";
import { ReaderControls, TurnButton } from "./reader-controls";
import { ReaderHeader } from "./reader-header";
import type { useReaderFullscreen } from "./use-reader-fullscreen";
import { useReaderInput } from "./use-reader-input";
import type { useReaderPosition } from "./use-reader-position";
import "./reader.css";

type Props = Pick<ReturnType<typeof useReaderFullscreen>, "idle" | "fullscreen" | "toggleFullscreen"> & {
  chapter: Publication | Comic;
  mode: ReadingMode;
  changeMode: (mode: ReadingMode) => void;
  reading: ReturnType<typeof useReaderPosition>;
  onClosePreview?: () => void;
  openChapter?: (id: string, fromEnd: boolean) => void;
  renderPage: (index: number, turn?: (direction: -1 | 1) => void) => ReactNode;
  chapterEnd: ReactNode;
  children?: ReactNode;
};

export function ReaderView({
  chapter, mode, changeMode, reading, idle, fullscreen, toggleFullscreen, onClosePreview, openChapter, renderPage, chapterEnd, children,
}: Props) {
  const publication = "_id" in chapter ? chapter : undefined;
  const { previousChapter, nextChapter } = publication ?? {};
  const count = chapter.pages.length;
  const vertical = chapter.webtoon;
  const rtl = !vertical && "readingDirection" in chapter && chapter.readingDirection === "rtl";
  const continuous = mode === "scroll";
  const reader = useRef<HTMLElement>(null);
  const [headerHidden, setHeaderHidden] = useState(false);
  const lastScrollTop = useRef(0);
  const { viewport, onScroll, goTo, position, zoom, changeZoom, sharedScroll, details } = reading;

  // Le recentrage du zoom ne doit pas faire disparaître les commandes en cours d’utilisation.
  useLayoutEffect(() => {
    if (continuous && !vertical) lastScrollTop.current = viewport.current?.scrollTop ?? 0;
  }, [continuous, vertical, viewport, zoom]);

  const previous = position.previous ?? previousChapter ?? null;
  const next = position.next ?? nextChapter ?? null;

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
    else if (target) openChapter?.(target._id, direction === -1);
  }

  function turnBySide(side: -1 | 1, byScreen = false) {
    turn(rtl && !byScreen ? (side === -1 ? 1 : -1) : side, byScreen);
  }
  const input = useReaderInput({ reader, scrollView: sharedScroll ? viewport : undefined, fullscreen, toggleFullscreen, turn: turnBySide, goTo, count, zoom, changeZoom });
  const start = continuous ? 0 : position.first;
  const end = continuous ? count : position.last + 1;
  const pair = mode === "spread" && end - start === 2 && !("_id" in chapter)
    ? chapter.pages.slice(start, end) : null;
  const sheetStyle = {
    "--scale": zoom / 100,
    "--pair-width": pair && pair[0].width + pair[1].width,
    "--pair-height": pair && Math.max(pair[0].height, pair[1].height),
    "--left-width": pair?.[rtl ? 1 : 0].width,
    "--right-width": pair?.[rtl ? 0 : 1].width,
  } as CSSProperties;
  const upcoming = publication?.pages[end];
  const ending = end === count && chapterEnd;
  // La fin d’une BD reste hors de la zone mesurée pour le zoom et le marque-page.
  const belowPages = (
    <>
      {!vertical && ending}
      <div hidden={fullscreen}>{children}</div>
    </>
  );
  return (
    <>
      <section
        id={sharedScroll ? undefined : "haut-de-page"} ref={reader} aria-label="Lecteur de bande dessinée" tabIndex={-1}
        data-webtoon={vertical || undefined}
        data-reader-scroll={sharedScroll ? mode : undefined}
        data-header-hidden={(sharedScroll && headerHidden) || undefined}
        data-idle={idle || undefined}
        className={cn("comic-reader @container/reader grid h-dvh grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] bg-background", fullscreen && "reader-fullscreen")}
      >
        {upcoming && <link rel="preload" as="image" href={typeof upcoming === "string" ? upcoming : upcoming.src} fetchPriority="low" />}
        <ReaderHeader
          onClosePreview={onClosePreview} chapter={chapter} mode={mode} fullscreen={fullscreen} toggleFullscreen={toggleFullscreen}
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
              if (isReaderPageTarget(event)) setHeaderHidden(false);
            } : undefined}
            onScroll={(event) => {
              onScroll();
              if (sharedScroll) updateHeader(event.currentTarget);
            }}
          >
            <div id={sharedScroll ? "haut-de-page" : undefined} className="reader-sheets" data-mode={mode} data-pair={pair ? "" : undefined} style={sheetStyle}>
              {chapter.pages.slice(start, end).map((_, offset) => {
                const index = rtl && mode === "spread" ? end - offset - 1 : start + offset;
                return <Fragment key={index}>{renderPage(index, mode === "page" && zoom <= 100 ? turnBySide : undefined)}</Fragment>;
              })}
            </div>
            {vertical && <>{ending}<EpisodeProgress /></>}
            {sharedScroll && (
              <div className="reader-details sticky left-0 cursor-auto bg-background" hidden={fullscreen && (vertical || !ending)}>
                {belowPages}
              </div>
            )}
          </div>
          {!vertical && !details?.inDetails && <TurnButton side rtl={rtl} direction={-1} target={previous} turn={turn} />}
          {!vertical && !details?.inDetails && <TurnButton side rtl={rtl} direction={1} target={next} turn={turn} />}
        </div>
        {!vertical && <ReaderControls
          rtl={rtl} count={count} comments={publication?.commentCount} details={details} position={position} goTo={goTo}
          previous={previous} next={next} turn={turn} zoom={zoom} changeZoom={changeZoom} fullscreen={fullscreen}
        />}
      </section>
      {!sharedScroll && belowPages}
    </>
  );
}
