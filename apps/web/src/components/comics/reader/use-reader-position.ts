import { useNavigate } from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { clamp, type Point } from "@/lib/comic/geometry";
import { chapterHeight, chapterScrollEnd, readingPosition, type ReadingMode } from "@/lib/comic/reader";
import type { ReadingProgress } from "@/lib/comic/reading-progress";

export function useReaderPosition(mode: ReadingMode, count: number, fullscreen: boolean, startAtEnd: boolean, initial?: Pick<ReadingProgress, "index" | "mode" | "zoom">, webtoon = false, firstPageAlone = false) {
  const navigate = useNavigate();
  const viewport = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(startAtEnd ? count - 1 : Math.min(initial?.index ?? 0, count - 1));
  const [zoom, setZoom] = useState(initial?.mode === mode ? initial.zoom : 100);
  const position = readingPosition(mode, index, count, firstPageAlone);
  const sharedScroll = mode === "scroll" || zoom > 100 || (fullscreen && position.last === count - 1);
  const anchor = useRef<Point | null>(null);
  const detailsOrigin = useRef<Point | null>(null);
  const [detailsAccess, setDetailsAccess] = useState<"scroll" | "shortcut" | null>(null);

  // Un saut depuis la barre de lecture doit permettre de retrouver la planche
  // exacte sans marquer les pages intermédiaires comme lues.
  function rememberPosition(event?: MouseEvent<HTMLAnchorElement>) {
    if (event && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
    const view = viewport.current;
    if (view && view.scrollTop <= chapterScrollEnd(view) + 1) {
      detailsOrigin.current = { x: view.scrollLeft, y: view.scrollTop };
    }
  }

  // Un rechargement après le retour doit reprendre la lecture, sans rouvrir l’ancre.
  function clearHash() {
    if (window.location.hash) void navigate({ hash: "", replace: true, resetScroll: false });
  }

  function returnToReading(event: MouseEvent<HTMLAnchorElement>) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const view = viewport.current;
    if (!view) return;
    event.preventDefault();
    clearHash();
    if (detailsOrigin.current) view.scrollLeft = detailsOrigin.current.x;
    view.scrollTop = detailsOrigin.current?.y ?? chapterScrollEnd(view);
    view.focus({ preventScroll: true });
  }

  function goTo(page: number) {
    setIndex(page);
    const view = viewport.current;
    if (!view || mode !== "scroll") return;
    const sheet = view.querySelector<HTMLElement>(`[data-page="${page}"]`);
    if (sheet) view.scrollTop = page === 0 ? 0 : Math.min(sheet.offsetTop, chapterScrollEnd(view));
  }

  function restart() {
    const view = viewport.current;
    if (!view) return;
    clearHash();
    detailsOrigin.current = null;
    setIndex(0);
    view.scrollTop = 0;
    view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
    if (!sharedScroll) view.closest(".comic-reader")?.scrollIntoView?.({ block: "start" });
    view.focus({ preventScroll: true });
  }

  function onScroll() {
    const view = viewport.current;
    if (!view || !sharedScroll) return;
    const { scrollTop, clientHeight } = view;
    const end = chapterScrollEnd(view);
    if (!webtoon) {
      const pastEnd = scrollTop > end + 1;
      if (pastEnd && detailsOrigin.current !== null) {
        setDetailsAccess("shortcut");
        return;
      }
      setDetailsAccess(pastEnd ? "scroll" : null);
      detailsOrigin.current = null;
    }
    // Dans une planche agrandie, le défilement déplace la vue sans tourner la page.
    if (mode !== "scroll" || count < 2) return;
    const last = webtoon && view.querySelector<HTMLElement>(`[data-page="${count - 1}"]`);
    if (last && last.offsetHeight && scrollTop + clientHeight >= last.offsetTop + last.offsetHeight - 1) {
      setIndex(count - 1);
      return;
    }
    if (scrollTop <= 0) {
      setIndex(0);
      return;
    }
    if (scrollTop >= end - 1) {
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
    detailsOrigin.current = null;
    setDetailsAccess(null);
    view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
    if (mode === "scroll") goTo(position.first);
    else view.scrollTop = 0;
  }, [mode, spreadStart, fullscreen]);

  function changeZoom(percent: number) {
    const view = viewport.current;
    const value = clamp(percent, 50, 300);
    if (!view || value === zoom) return;
    const left = detailsOrigin.current?.x ?? view.scrollLeft;
    const top = detailsOrigin.current?.y ?? Math.min(view.scrollTop, chapterScrollEnd(view));
    anchor.current = {
      x: (left + view.clientWidth / 2) / view.scrollWidth,
      y: (top + view.clientHeight / 2) / chapterHeight(view),
    };
    setZoom(value);
  }

  useLayoutEffect(() => {
    const view = viewport.current;
    if (!view || !anchor.current) return;
    detailsOrigin.current = null;
    setDetailsAccess(null);
    view.scrollLeft = anchor.current.x * view.scrollWidth - view.clientWidth / 2;
    view.scrollTop = Math.min(chapterScrollEnd(view), anchor.current.y * chapterHeight(view) - view.clientHeight / 2);
    anchor.current = null;
  }, [zoom]);

  const details = sharedScroll && !webtoon ? {
    inDetails: detailsAccess !== null, fromShortcut: detailsAccess === "shortcut", rememberPosition, returnToReading,
  } : undefined;
  return { viewport, onScroll, goTo, restart, position, index, zoom, changeZoom, sharedScroll, details, detailsOrigin };
}

export type ReaderDetails = ReturnType<typeof useReaderPosition>["details"];
