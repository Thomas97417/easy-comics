import { useLayoutEffect, useRef, type RefObject } from "react";
import { clamp } from "@/lib/comic/geometry";
import { saveProgress, type ReadingProgress } from "@/lib/comic/reading-progress";

type Props = {
  storageKey?: string;
  viewport: RefObject<HTMLDivElement | null>;
  initial?: ReadingProgress;
  fullscreen: boolean;
} & Omit<ReadingProgress, "x" | "y">;

export function useReadingProgress({ storageKey, viewport, initial, publicationId, index, mode, zoom, fullscreen }: Props) {
  const latest = useRef(initial);

  useLayoutEffect(() => {
    const view = viewport.current;
    const sheet = view?.querySelector<HTMLElement>(`[data-page="${index}"]`);
    if (!storageKey || !view || !sheet) return;

    let height = sheet.offsetHeight;
    let width = view.scrollWidth - view.clientWidth;
    // Le décalage vertical est relatif à la planche, pas à la hauteur du chapitre.
    const measure = () => {
      latest.current = {
        publicationId, index, mode, zoom,
        x: width > 0 ? clamp(view.scrollLeft / width, 0, 1) : 0.5,
        y: height ? (view.scrollTop - sheet.offsetTop) / height : 0,
      };
    };
    const restore = () => {
      height = sheet.offsetHeight;
      width = view.scrollWidth - view.clientWidth;
      const saved = latest.current;
      if (!saved || saved.index !== index || saved.mode !== mode || saved.zoom !== zoom) return;
      view.scrollLeft = saved.x * width;
      view.scrollTop = sheet.offsetTop + saved.y * height;
    };

    let timer: number | undefined;
    const save = () => {
      window.clearTimeout(timer);
      timer = undefined;
      if (latest.current) saveProgress(storageKey, latest.current);
    };
    const schedule = () => {
      // À la sortie du plein écran, le navigateur peut d’abord recadrer le
      // défilement dans la nouvelle fenêtre, avant la notification de taille.
      if (height > 0 && (height !== sheet.offsetHeight || width !== view.scrollWidth - view.clientWidth)) {
        restore();
        return;
      }
      measure();
      window.clearTimeout(timer);
      timer = window.setTimeout(save, 150);
    };
    const flush = () => {
      if (timer !== undefined) save();
    };

    restore();
    measure();
    save();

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
  }, [storageKey, viewport, publicationId, index, mode, zoom, fullscreen]);
}
