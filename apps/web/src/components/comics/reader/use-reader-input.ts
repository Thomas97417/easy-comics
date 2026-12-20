import { useEffect, useEffectEvent, useRef, type PointerEvent, type RefObject, type Touch, type TouchEvent } from "react";
import { chapterScrollEnd, isReaderPageTarget } from "@/lib/comic/reader";

type Props = {
  reader: RefObject<HTMLElement | null>;
  scrollView?: RefObject<HTMLDivElement | null>;
  fullscreen: boolean;
  toggleFullscreen: () => void;
  turn: (direction: -1 | 1, byScreen?: boolean) => void;
  goTo: (index: number) => void;
  count: number;
  zoom: number;
  changeZoom: (percent: number) => void;
};

export function useReaderInput({ reader, scrollView, fullscreen, toggleFullscreen, turn, goTo, count, zoom, changeZoom }: Props) {
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    const element = reader.current;
    if (fullscreen && event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      toggleFullscreen();
      return;
    }
    if (!element || event.defaultPrevented || event.isComposing) return;
    if (event.ctrlKey || event.metaKey || event.altKey || (event.shiftKey && event.key !== "+")) return;
    if (event.target instanceof Element) {
      const dialog = element.closest("[role=dialog]");
      if (event.target !== document.body && event.target !== dialog && !element.contains(event.target)) return;
      if (event.target.closest(".reader-details, input:not([type=range]), textarea, select, [contenteditable], [role=menu]")) return;
      // Le curseur gère lui-même les flèches et les touches Début et Fin.
      if (event.target.closest("input[type=range], [role=slider]") && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    }
    if (!fullscreen && element.getBoundingClientRect().bottom < window.innerHeight / 2) return;

    // Fin atteint les commandes du chapitre, même avec une longue discussion.
    const view = scrollView?.current;
    if (view && event.key === "End" && element.hasAttribute("data-webtoon")) {
      const end = chapterScrollEnd(view);
      if (view.scrollTop > end) return;
      view.scrollTop = end;
      event.preventDefault();
      return;
    }
    if (view && (event.key === "PageDown" || event.key === "PageUp")) {
      const down = event.key === "PageDown";
      if (down ? view.scrollTop + view.clientHeight >= view.scrollHeight - 1 : view.scrollTop <= 0) return;
      turn(down ? 1 : -1, true);
      event.preventDefault();
      return;
    }
    switch (event.key.toLowerCase()) {
      case "arrowleft": turn(-1); break;
      case "arrowright": turn(1); break;
      case "home": goTo(0); break;
      case "end": goTo(count - 1); break;
      case "+": case "=": changeZoom(zoom + 25); break;
      case "-": changeZoom(zoom - 25); break;
      case "0": changeZoom(100); break;
      case "f":
        if (!event.repeat) toggleFullscreen();
        break;
      default: return;
    }
    event.preventDefault();
  });

  useEffect(() => {
    // La fenêtre d’aperçu intercepte les flèches avant qu’elles atteignent window.
    const dialog = reader.current?.closest<HTMLElement>("[role=dialog]");
    const capture = !!dialog;
    const onKey = (event: KeyboardEvent) => {
      if (dialog && event.key === "Escape") return;
      handleKey(event);
    };
    window.addEventListener("keydown", onKey, capture);
    return () => window.removeEventListener("keydown", onKey, capture);
  }, [reader]);

  const start = useRef<Touch | null>(null);
  function onTouchStart(event: TouchEvent) {
    start.current = isReaderPageTarget(event) && event.touches.length === 1 && zoom <= 100 ? event.touches[0] : null;
  }
  function onTouchEnd(event: TouchEvent) {
    const origin = start.current;
    start.current = null;
    if (!origin || event.touches.length || (window.visualViewport?.scale ?? 1) > 1) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - origin.clientX;
    const dy = touch.clientY - origin.clientY;
    if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 2)) turn(dx < 0 ? 1 : -1);
  }
  return { onTouchStart, onTouchEnd, ...readerPanHandlers(zoom) };
}

export function readerPanHandlers(zoom: number) {
  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (zoom > 100 && event.pointerType === "mouse" && event.button === 0 && isReaderPageTarget(event)) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const view = event.currentTarget;
    if (event.pointerType !== "mouse" || !view.hasPointerCapture(event.pointerId)) return;
    view.scrollLeft -= event.movementX;
    view.scrollTop -= event.movementY;
  }
  return { onPointerDown, onPointerMove };
}
