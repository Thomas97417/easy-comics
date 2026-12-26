import { useNavigate } from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Publication } from "@/lib/comic/reader";
import { CommentDraftProvider } from "../publication-comments";
import { useChapterView } from "../use-chapter-view";
import { ReaderView } from "./reader-view";
import { EpisodeEnd } from "./episode-controls";
import { ReaderPage } from "./reader-page";
import { useReaderFullscreen } from "./use-reader-fullscreen";
import { useReaderPosition } from "./use-reader-position";
import { useReadingAccount, useReaderStorage, type ReadingAccount } from "./use-reader-storage";
import { useReadingProgress } from "./use-reading-progress";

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
  const { _id, title, pages } = publication;
  const count = pages.length;
  const vertical = publication.webtoon;
  const { trackView, finish } = useChapterView(_id, publication.previousChapter?._id);
  const { initial, mode, changeMode, persist } = useReaderStorage(publication, account, startAtEnd);
  const reading = useReaderPosition(mode, count, fullscreen, startAtEnd, initial, vertical, publication.firstPageAlone);
  const { viewport, restart, position, index, zoom, details, detailsOrigin } = reading;
  useReadingProgress({
    persist, viewport, detailsOrigin, openedChapter, initial, publicationId: _id, index, mode, zoom, fullscreen,
    onFinish: finish, lastPage: mode === "scroll" || position.last === count - 1 ? count - 1 : undefined,
  });

  // La résolution du compte remonte le chapitre après le défilement du routeur.
  useLayoutEffect(() => {
    if (!window.location.hash) return;
    const target = document.getElementById(window.location.hash.slice(1));
    if (target && viewport.current?.contains(target)) {
      if (target.closest(".reader-details")) details?.rememberPosition();
      target.scrollIntoView();
    }
  }, [viewport]);

  return (
    <CommentDraftProvider>
      <ReaderView
        chapter={publication} reading={reading} mode={mode} changeMode={changeMode} openChapter={openChapter}
        idle={idle} fullscreen={fullscreen} toggleFullscreen={toggleFullscreen}
        renderPage={(i, turn) => (
          <ReaderPage page={pages[i]} title={title} index={i} turn={turn}
            trackView={mode !== "scroll" || i === position.first ? trackView : undefined} />
        )}
        chapterEnd={<EpisodeEnd publication={publication} openChapter={openChapter} fullscreen={fullscreen} restart={restart} />}
      >
        {children}
      </ReaderView>
    </CommentDraftProvider>
  );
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
