import { useLayoutEffect, useRef, type RefObject } from "react";
import { clamp, type Point } from "@/lib/comic/geometry";
import { chapterScrollEnd } from "@/lib/comic/reader";
import type { ReadingProgress } from "@/lib/comic/reading-progress";

type Props = {
  persist?: (progress: ReadingProgress, reachedEnd?: boolean) => void;
  viewport: RefObject<HTMLDivElement | null>;
  detailsOrigin: RefObject<Point | null>;
  openedChapter: RefObject<string | null>;
  initial?: ReadingProgress;
  lastPage?: number;
  onFinish: (page: number) => void;
  fullscreen: boolean;
} & Omit<ReadingProgress, "x" | "y">;

export function useReadingProgress({
  persist, viewport, detailsOrigin, openedChapter, initial, publicationId, index, mode, zoom, fullscreen, lastPage, onFinish,
}: Props) {
  const latest = useRef<ReadingProgress>(undefined);
  const active = useRef(false);
  const finished = useRef(false);

  useLayoutEffect(() => {
    const view = viewport.current;
    const sheet = view?.querySelector<HTMLElement>(`[data-page="${index}"]`);
    if (!persist || !view || !sheet) return;

    // Parcourir les commentaires ne doit ni déplacer le marque-page au-delà
    // du chapitre ni provoquer de nouvelles écritures sur le compte.
    const readingTop = () => Math.min(view.scrollTop, chapterScrollEnd(view));
    let height = sheet.offsetHeight;
    let width = view.scrollWidth - view.clientWidth;
    let top = readingTop();
    let left = view.scrollLeft;
    // Le décalage vertical est relatif à la planche, pas à la hauteur du chapitre.
    const measure = () => {
      top = readingTop();
      left = view.scrollLeft;
      latest.current = {
        publicationId, index, mode, zoom,
        x: width > 0 ? clamp(left / width, 0, 1) : 0.5,
        y: height ? (top - sheet.offsetTop) / height : 0,
      };
    };
    const restore = () => {
      height = sheet.offsetHeight;
      width = view.scrollWidth - view.clientWidth;
      const saved = latest.current;
      if (!saved || saved.index !== index || saved.mode !== mode || saved.zoom !== zoom) return false;
      view.scrollLeft = saved.x * width;
      const end = chapterScrollEnd(view);
      if (view.scrollTop <= end) view.scrollTop = Math.min(end, sheet.offsetTop + saved.y * height);
      top = readingTop();
      left = view.scrollLeft;
      return true;
    };

    let timer: number | undefined;
    const save = (reachedEnd?: boolean) => {
      window.clearTimeout(timer);
      timer = undefined;
      active.current = true;
      const current = latest.current;
      if (!current) return;
      // Plusieurs tranches courtes peuvent tenir simultanément dans la fenêtre.
      if (reachedEnd && mode === "scroll" && lastPage !== undefined && lastPage !== index) {
        const last = view.querySelector<HTMLElement>(`[data-page="${lastPage}"]`);
        if (last?.offsetHeight) {
          persist({ ...current, index: lastPage, y: (readingTop() - last.offsetTop) / last.offsetHeight }, true);
          return;
        }
      }
      persist(current, reachedEnd);
    };
    const schedule = () => {
      if (detailsOrigin.current !== null && view.scrollTop > chapterScrollEnd(view) + 1) return;
      // À la sortie du plein écran, le navigateur peut d’abord recadrer le
      // défilement dans la nouvelle fenêtre, avant la notification de taille.
      if (height > 0 && (height !== sheet.offsetHeight || width !== view.scrollWidth - view.clientWidth)) {
        restore();
        return;
      }
      if (readingTop() === top && view.scrollLeft === left) return;
      active.current = true;
      measure();
      window.clearTimeout(timer);
      timer = window.setTimeout(save, 150);
    };
    const flush = () => {
      if (timer !== undefined) save();
    };

    // Changer de compte dans un chapitre déjà ouvert ne constitue pas une
    // nouvelle lecture. Attendre un geste avant de remplacer son marque-page.
    const firstLayout = !latest.current;
    if (firstLayout) {
      latest.current = initial;
      active.current = openedChapter.current !== publicationId;
    }
    if (!restore()) {
      measure();
      if (!firstLayout || (!initial && openedChapter.current !== publicationId)) save();
    }
    openedChapter.current = publicationId;

    const image = lastPage === undefined ? null : view.querySelector<HTMLImageElement>(`[data-page="${lastPage}"] img`);
    const stopWatching = lastPage !== undefined && image && !finished.current && watchPageEnd(view, image, () => {
      if (!active.current || finished.current || detailsOrigin.current !== null) return;
      finished.current = true;
      onFinish(lastPage);
      save(true);
    });

    // Les dimensions de certaines publications arrivent avec les images.
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(restore) : null;
    observer?.observe(view);
    observer?.observe(sheet);
    if (sheet.parentElement) observer?.observe(sheet.parentElement);
    // Recaler avant que le lecteur ne détermine quelle page est visible.
    view.addEventListener("scroll", schedule, true);
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", flush);
    return () => {
      flush();
      if (stopWatching) stopWatching();
      observer?.disconnect();
      view.removeEventListener("scroll", schedule, true);
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", flush);
    };
  }, [persist, viewport, detailsOrigin, openedChapter, initial, publicationId, index, mode, zoom, fullscreen, lastPage, onFinish]);
}

// La dernière page peut être préchargée, hors écran ou plus haute que la fenêtre.
function watchPageEnd(view: HTMLElement, image: HTMLImageElement, finish: () => void) {
  const check = () => {
    if (!image.complete || !image.naturalWidth || !image.isConnected || document.visibilityState !== "visible") return;
    const page = image.getBoundingClientRect();
    const frame = view.getBoundingClientRect();
    if (page.bottom > Math.max(0, frame.top) && page.bottom <= Math.min(window.innerHeight, frame.bottom) + 1 &&
      page.right > frame.left && page.right <= frame.right + 1) finish();
  };
  // Attendre que le ratio de l’image chargée soit appliqué au lecteur.
  let frame = window.requestAnimationFrame(check);
  const afterLoad = () => {
    window.cancelAnimationFrame(frame);
    frame = window.requestAnimationFrame(check);
  };
  const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
  observer?.observe(view);
  observer?.observe(image);
  image.addEventListener("load", afterLoad);
  view.addEventListener("scroll", check);
  window.addEventListener("scroll", check);
  document.addEventListener("visibilitychange", check);
  return () => {
    window.cancelAnimationFrame(frame);
    observer?.disconnect();
    image.removeEventListener("load", afterLoad);
    view.removeEventListener("scroll", check);
    window.removeEventListener("scroll", check);
    document.removeEventListener("visibilitychange", check);
  };
}
