import { useEffect, useState, useSyncExternalStore } from "react";
import type { ComicCardData } from "../comic-cards";

const rotationDelay = 8_000;
const manualRotationDelay = 16_000;
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function watchVisibility(update: () => void) {
  document.addEventListener("visibilitychange", update);
  return () => document.removeEventListener("visibilitychange", update);
}

function watchMotionPreference(update: () => void) {
  const media = window.matchMedia(reducedMotionQuery);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

export function useFeaturedCarousel(items: readonly Pick<ComicCardData, "_id">[], isReading: boolean) {
  const [selection, setSelection] = useState<{ id?: ComicCardData["_id"]; manual: boolean }>({ manual: false });
  const [playback, setPlayback] = useState<boolean>();
  const pageVisible = useSyncExternalStore(watchVisibility, () => document.visibilityState === "visible", () => false);
  const reducedMotion = useSyncExternalStore(watchMotionPreference, () => window.matchMedia(reducedMotionQuery).matches, () => false);
  const isPlaying = playback ?? !reducedMotion;
  const index = Math.max(0, items.findIndex((item) => item._id === selection.id));
  const activeId = items[index]?._id;
  const nextId = (items[index + 1] ?? items[0])?._id;
  const canRotate = items.length > 1 && isPlaying && pageVisible && !isReading;

  useEffect(() => {
    if (!canRotate) return;
    const timer = setTimeout(() => {
      setSelection((current) => current === selection ? { id: nextId, manual: false } : current);
    }, selection.manual ? manualRotationDelay : rotationDelay);
    return () => clearTimeout(timer);
  }, [canRotate, activeId, nextId, selection]);

  function showSlide(index: number) {
    const item = items[index];
    if (item) setSelection({ id: item._id, manual: true });
  }

  return {
    index, isPlaying, selectedManually: selection.manual, showSlide,
    togglePlayback: () => setPlayback((previous) => !(previous ?? !reducedMotion)),
  };
}
