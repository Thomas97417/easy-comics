import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { FeaturedItem } from "./discover-feature";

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

export function useFeaturedCarousel(items: readonly Pick<FeaturedItem, "_id">[], isReading: boolean) {
  const [selection, setSelection] = useState<{ id?: FeaturedItem["_id"]; manual: boolean }>({ manual: false });
  const pageVisible = useSyncExternalStore(watchVisibility, () => document.visibilityState === "visible", () => false);
  const reducedMotion = useSyncExternalStore(watchMotionPreference, () => window.matchMedia(reducedMotionQuery).matches, () => false);
  const selectedIndex = items.findIndex((item) => item._id === selection.id);
  if (selection.id && selectedIndex === -1) setSelection({ manual: false });
  const index = Math.max(0, selectedIndex);
  const activeId = items[index]?._id;
  const nextId = (items[index + 1] ?? items[0])?._id;
  const canRotate = items.length > 1 && !reducedMotion && pageVisible && !isReading;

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

  return { index, selectedManually: selection.manual, showSlide };
}

type SlideLayers = { current?: FeaturedItem; previous?: FeaturedItem };

function slideKey(item: FeaturedItem) {
  const artwork = "rank" in item ? item.series.map(({ cover }) => cover).join("|") : item.cover;
  return `${item._id}-${artwork}`;
}

export function useFeaturedSlides(items: FeaturedItem[], activeItem?: FeaturedItem) {
  const [{ current, previous }, setLayers] = useState<SlideLayers>({});
  const show = useCallback((item: FeaturedItem) => {
    setLayers((layers) => {
      if (layers.current && slideKey(layers.current) === slideKey(item)) return layers;
      return { current: item, previous: layers.current };
    });
  }, []);

  // Conserver la diapositive complète pendant le chargement de l’autre onglet et le fondu.
  const mounted = new Map(items.map((item) => [slideKey(item), item]));
  for (const layer of [current, previous]) {
    if (layer && !mounted.has(slideKey(layer))) mounted.set(slideKey(layer), layer);
  }
  const slides = Array.from(mounted, ([key, item]) => {
    const active = item === activeItem;
    const front = current ? key === slideKey(current) : active;
    const leaving = !!previous && key === slideKey(previous);
    return { key, item, active, visible: front || leaving, interactive: active && front, entering: front && !!previous, leaving };
  });
  return { slides, show, finish: () => setLayers({ current }) };
}
