import { useLayoutEffect, useRef, useState } from "react";
import { clamp } from "@/lib/comic/geometry";
import { chapterHeight, chapterScrollEnd, readingPosition, type ReadingMode } from "@/lib/comic/reader";
import type { ReadingProgress } from "@/lib/comic/reading-progress";

export function useReaderPosition(mode: ReadingMode, count: number, fullscreen: boolean, startAtEnd: boolean, initial?: ReadingProgress, webtoon = false) {
  const viewport = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(startAtEnd ? count - 1 : Math.min(initial?.index ?? 0, count - 1));
  const [zoom, setZoom] = useState(initial?.mode === mode ? initial.zoom : 100);
  const position = readingPosition(mode, index, count);
  const anchor = useRef<{ x: number; y: number } | null>(null);

  function goTo(page: number) {
    setIndex(page);
    const view = viewport.current;
    if (!view || mode !== "scroll") return;
    const sheet = view.querySelector<HTMLElement>(`[data-page="${page}"]`);
    if (sheet) view.scrollTop = page === 0 ? 0 : Math.min(sheet.offsetTop, chapterScrollEnd(view));
  }

  function onScroll() {
    const view = viewport.current;
    if (!view || mode !== "scroll" || count < 2) return;
    const { scrollTop, scrollHeight, clientHeight } = view;
    const last = webtoon && view.querySelector<HTMLElement>(`[data-page="${count - 1}"]`);
    if (last && last.offsetHeight && scrollTop + clientHeight >= last.offsetTop + last.offsetHeight - 1) {
      setIndex(count - 1);
      return;
    }
    if (scrollTop <= 0) {
      setIndex(0);
      return;
    }
    if (scrollTop + clientHeight >= scrollHeight - 1) {
      setIndex(count - 1);
      return;
    }
    const marker = scrollTop + clientHeight * 0.35;
    const sheets = view.querySelectorAll<HTMLElement>("[data-page]");
    for (let i = 0; i < sheets.length; i++) {
      if (sheets[i].offsetTop + sheets[i].offsetHeight > marker) {
        setIndex(i);
        break;
      }
    }
  }

  // La page courante change aussi pendant le défilement libre. Ne recaler la
  // planche que lors d’un changement de disposition ou d’un saut explicite.
  const spreadStart = mode === "scroll" ? null : position.first;
  useLayoutEffect(() => {
    const view = viewport.current;
    if (!view) return;
    anchor.current = null;
    view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
    if (mode === "scroll") goTo(position.first);
    else view.scrollTop = 0;
  }, [mode, spreadStart, fullscreen]);

  function changeZoom(percent: number) {
    const view = viewport.current;
    const value = clamp(percent, 50, 300);
    if (!view || value === zoom) return;
    anchor.current = {
      x: (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth,
      y: (view.scrollTop + view.clientHeight / 2) / chapterHeight(view),
    };
    setZoom(value);
  }

  useLayoutEffect(() => {
    const view = viewport.current;
    if (!view || !anchor.current) return;
    view.scrollLeft = anchor.current.x * view.scrollWidth - view.clientWidth / 2;
    view.scrollTop = anchor.current.y * chapterHeight(view) - view.clientHeight / 2;
    anchor.current = null;
  }, [zoom]);

  return { viewport, onScroll, goTo, position, index, zoom, changeZoom };
}
