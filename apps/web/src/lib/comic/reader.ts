import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { clamp } from "./geometry";

export type Publication = NonNullable<FunctionReturnType<typeof api.comicPublications.get>>;
export type ReadingMode = "page" | "spread" | "scroll";

// Les événements des fenêtres ouvertes depuis le lecteur remontent aussi par React.
// Seules les planches et leurs marges doivent déclencher les gestes de lecture.
export function isReaderPageTarget({ target, currentTarget }: Pick<Event, "target" | "currentTarget">) {
  return target === currentTarget || (target instanceof Element && !!target.closest(".reader-sheets"));
}

// Les planches et les commentaires défilent ensemble. Seule la partie qui
// précède les détails de publication compte pour les commandes de lecture.
export function chapterHeight(view: HTMLElement) {
  return view.querySelector<HTMLElement>(".reader-details")?.offsetTop || view.scrollHeight;
}

export function chapterScrollEnd(view: HTMLElement) {
  return Math.max(0, chapterHeight(view) - view.clientHeight);
}

export function readingPosition(mode: ReadingMode, index: number, count: number, firstPageAlone = false) {
  const size = mode === "spread" ? 2 : 1;
  const offset = mode === "spread" && firstPageAlone ? 1 : 0;
  const start = (i: number) => Math.max(0, Math.floor((i - offset) / size) * size + offset);
  const first = start(clamp(index, 0, count - 1));
  const last = first < offset ? 0 : Math.min(first + size, count) - 1;
  return {
    first, last, step: size, offset,
    lastStart: start(count - 1),
    previous: first === 0 ? null : start(first - 1),
    next: last + 1 >= count ? null : last + 1,
    label: first === last ? `${first + 1}` : `${first + 1}–${last + 1}`,
  };
}
