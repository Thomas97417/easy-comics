import { completionAfterRead, legacyFullPage } from "@my-better-t-app/backend/reading-position";
import { z } from "zod";
import type { ReadingMode } from "./reader";

const modeKey = "trame:reading-mode";
const seriesPrefix = "trame:reading:series:";
const progressEvent = "trame:series-progress";
const mode = z.enum(["page", "spread", "scroll"]);
const progress = z.object({
  publicationId: z.string().min(1),
  index: z.int().nonnegative(),
  mode,
  zoom: z.int().min(50).max(300),
  x: z.number().min(0).max(1),
  y: z.number(),
});

export type ReadingProgress = z.infer<typeof progress>;
const localProgress = progress.extend({
  updatedAt: z.number().optional(),
  completedThrough: z.int().positive().nullish(),
  nextWasAvailable: z.boolean().optional(),
});

export function seriesProgressKey(seriesId: string) {
  return seriesPrefix + seriesId;
}

export function readReaderValue(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeReaderValue(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    // Le lecteur reste utilisable quand le stockage est désactivé ou plein.
    return false;
  }
}

export function readMode(): ReadingMode {
  return mode.safeParse(readReaderValue(modeKey)).data ?? "page";
}

export function saveMode(value: ReadingMode) {
  writeReaderValue(modeKey, value);
}

export function parseProgress(value: string | null) {
  if (!value) return;
  try {
    return localProgress.safeParse(JSON.parse(value)).data;
  } catch {
    return undefined;
  }
}

export function saveProgress(key: string, value: ReadingProgress, chapter?: number, reachedEnd = false, hasNext = false) {
  const previous = parseProgress(readReaderValue(key));
  const status = completionAfterRead(previous, chapter, reachedEnd, hasNext);
  const saved = writeReaderValue(key, JSON.stringify({ ...value, updatedAt: Date.now(), ...status }));
  // L’événement storage ne se déclenche que dans les autres onglets.
  if (saved) window.dispatchEvent(new window.Event(progressEvent));
}

export function localSeriesProgress() {
  const series = [];
  try {
    const storage = window.localStorage;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(seriesPrefix)) continue;
      const saved = parseProgress(readReaderValue(key));
      if (saved) series.push({
        seriesId: key.slice(seriesPrefix.length),
        publicationId: saved.publicationId,
        index: saved.index,
        y: saved.y,
        completedThrough: saved.completedThrough ?? undefined,
        nextWasAvailable: saved.nextWasAvailable,
        legacy: saved.completedThrough === undefined && legacyFullPage(saved) ? saved : undefined,
        updatedAt: saved.updatedAt ?? 0,
      });
    }
  } catch {
    return [];
  }
  return series.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function subscribeToProgress(refresh: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key.startsWith(seriesPrefix)) refresh();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(progressEvent, refresh);
  window.addEventListener("pageshow", refresh);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(progressEvent, refresh);
    window.removeEventListener("pageshow", refresh);
  };
}
