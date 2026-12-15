import { z } from "zod";
import type { ReadingMode } from "./reader";

const modeKey = "trame:reading-mode";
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

export function seriesProgressKey(seriesId: string) {
  return `trame:reading:series:${seriesId}`;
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
  } catch {
    // Le lecteur reste utilisable quand le stockage est désactivé ou plein.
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
    return progress.safeParse(JSON.parse(value)).data;
  } catch {
    return undefined;
  }
}

export function saveProgress(key: string, value: ReadingProgress) {
  writeReaderValue(key, JSON.stringify(value));
}
