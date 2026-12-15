import { useLayoutEffect, useRef, type RefObject } from "react";
import { clamp } from "@/lib/comic/geometry";
import type { ReadingProgress } from "@/lib/comic/reading-progress";

type Props = {
  persist?: (progress: ReadingProgress) => void;
  viewport: RefObject<HTMLDivElement | null>;
  openedChapter: RefObject<string | null>;
  initial?: ReadingProgress;
  fullscreen: boolean;
} & Omit<ReadingProgress, "x" | "y">;

export function useReadingProgress({
  persist, viewport, openedChapter, initial, publicationId, index, mode, zoom, fullscreen,
}: Props) {
  const latest = useRef<ReadingProgress>(undefined);

  useLayoutEffect(() => {
    const view = viewport.current;
    const sheet = view?.querySelector<HTMLElement>(`[data-page="${index}"]`);
    if (!persist || !view || !sheet) return;

    let height = sheet.offsetHeight;
    let width = view.scrollWidth - view.clientWidth;
    let top = view.scrollTop;
    let left = view.scrollLeft;
    // Le décalage vertical est relatif à la planche, pas à la hauteur du chapitre.
    const measure = () => {
      top = view.scrollTop;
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
      view.scrollTop = sheet.offsetTop + saved.y * height;
      top = view.scrollTop;
      left = view.scrollLeft;
      return true;
    };

    let timer: number | undefined;
    const save = () => {
      window.clearTimeout(timer);
      timer = undefined;
      if (latest.current) persist(latest.current);
    };
    const schedule = () => {
      // À la sortie du plein écran, le navigateur peut d’abord recadrer le
      // défilement dans la nouvelle fenêtre, avant la notification de taille.
      if (height > 0 && (height !== sheet.offsetHeight || width !== view.scrollWidth - view.clientWidth)) {
        restore();
        return;
      }
      if (view.scrollTop === top && view.scrollLeft === left) return;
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
    if (firstLayout) latest.current = initial;
    if (!restore()) {
      measure();
      if (!firstLayout || (!initial && openedChapter.current !== publicationId)) save();
    }
    openedChapter.current = publicationId;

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
      observer?.disconnect();
      view.removeEventListener("scroll", schedule, true);
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", flush);
    };
  }, [persist, viewport, openedChapter, initial, publicationId, index, mode, zoom, fullscreen]);
}
