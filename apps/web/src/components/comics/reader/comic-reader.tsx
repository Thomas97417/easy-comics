import { useNavigate } from "@tanstack/react-router";
import { useState, type CSSProperties } from "react";
import type { Publication, ReadingMode } from "@/lib/comic/reader";
import { cn } from "@/lib/utils";
import { useChapterView } from "../use-chapter-view";
import { ReaderControls, TurnButton } from "./reader-controls";
import { ReaderHeader } from "./reader-header";
import { ReaderPage } from "./reader-page";
import { useReaderFullscreen } from "./use-reader-fullscreen";
import { useReaderInput } from "./use-reader-input";
import { useReaderPosition } from "./use-reader-position";
import "./reader.css";

type ChapterProps = Pick<ReturnType<typeof useReaderFullscreen>, "reader" | "fullscreen" | "toggleFullscreen"> & {
  publication: Publication;
  mode: ReadingMode;
  changeMode: (mode: ReadingMode) => void;
  openChapter: (id: string, fromEnd: boolean) => void;
  startAtEnd: boolean;
};

function ReaderChapter({ publication, mode, changeMode, openChapter, startAtEnd, reader, fullscreen, toggleFullscreen }: ChapterProps) {
  const { _id, title, pages, previousChapter, nextChapter } = publication;
  const count = pages.length;
  const trackView = useChapterView(_id);
  const { viewport, onScroll, goTo, position, zoom, changeZoom } = useReaderPosition(mode, count, fullscreen, startAtEnd);
  const previous = position.previous ?? previousChapter;
  const next = position.next ?? nextChapter;

  function turn(direction: -1 | 1) {
    const target = direction === -1 ? previous : next;
    if (typeof target === "number") goTo(target);
    else if (target) openChapter(target._id, direction === -1);
  }

  const input = useReaderInput({ reader, fullscreen, toggleFullscreen, turn, goTo, count, zoom, changeZoom });
  const start = mode === "scroll" ? 0 : position.first;
  const end = mode === "scroll" ? count : position.last + 1;
  const upcoming = pages[end];
  return (
    <>
      {upcoming && <link rel="preload" as="image" href={typeof upcoming === "string" ? upcoming : upcoming.src} fetchPriority="low" />}
      <ReaderHeader
        publication={publication} mode={mode} fullscreen={fullscreen} toggleFullscreen={toggleFullscreen}
        changeMode={(value) => {
          if (value !== mode) {
            changeZoom(100);
            changeMode(value);
          }
        }}
      />
      <div className="reader-stage" data-navigation={count > 1 || previousChapter || nextChapter ? "" : undefined}>
        <div
          ref={viewport} role="region" aria-label="Planches" tabIndex={0}
          className={cn("reader-viewport focus-visible:outline-offset-[-2px]", zoom > 100 && "cursor-grab active:cursor-grabbing")}
          onScroll={onScroll} {...input}
        >
          <div className="reader-sheets" data-mode={mode} style={{ "--scale": zoom / 100 } as CSSProperties}>
            {pages.slice(start, end).map((page, offset) => (
              <ReaderPage
                key={start + offset} page={page} title={title} index={start + offset}
                trackView={mode !== "scroll" || offset === position.first ? trackView : undefined}
              />
            ))}
          </div>
        </div>
        <TurnButton side direction={-1} target={previous} turn={turn} />
        <TurnButton side direction={1} target={next} turn={turn} />
      </div>
      <ReaderControls
        count={count} comments={publication.commentCount} position={position} goTo={goTo}
        previous={previous} next={next} turn={turn} zoom={zoom} changeZoom={changeZoom} fullscreen={fullscreen}
      />
    </>
  );
}

export function ComicReader({ publication }: { publication: Publication }) {
  const navigate = useNavigate();
  const { reader, fullscreen, idle, toggleFullscreen } = useReaderFullscreen(publication._id);
  const [mode, setMode] = useState<ReadingMode>("page");
  const [lastPageOf, setLastPageOf] = useState<string>();

  function openChapter(publicationId: string, fromEnd: boolean) {
    setLastPageOf(fromEnd ? publicationId : undefined);
    void navigate({ to: "/publications/$publicationId", params: { publicationId } });
  }

  return (
    <section
      id="haut-de-page" ref={reader} aria-label="Lecteur de bande dessinée" tabIndex={-1}
      data-idle={idle || undefined}
      className={cn("grid h-dvh grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] bg-background", fullscreen && "reader-fullscreen")}
    >
      <ReaderChapter
        key={publication._id} publication={publication} openChapter={openChapter}
        mode={mode === "spread" && publication.pageCount < 2 ? "page" : mode} changeMode={setMode}
        reader={reader} fullscreen={fullscreen} toggleFullscreen={toggleFullscreen} startAtEnd={lastPageOf === publication._id}
      />
    </section>
  );
}
