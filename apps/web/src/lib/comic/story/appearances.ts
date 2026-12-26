import { normalizeSearchText } from "@my-better-t-app/backend/search-text";
import type { Comic } from "../model";
import { scriptLines } from "../script";
import { rightToLeft } from "../spreads";
import { beatTitle, type Scope, type StoryPlan } from "./plan";

export type Appearance = { view: Scope | "pages"; id: string; title: string };

// Les noms attribués aux cartes et aux répliques font foi, pas les mentions dans le texte.
export function characterAppearances(series: StoryPlan, comic: Comic) {
  const result = new Map<string, Appearance[]>();
  function add(name: string, appearance: Appearance) {
    const key = normalizeSearchText(name);
    if (!key) return;
    const entries = result.get(key) ?? [];
    entries.push(appearance);
    result.set(key, entries);
  }
  for (const beat of series.beats) add(beat.character, { view: "series", id: beat.id, title: beatTitle(beat) });
  for (const beat of comic.plot?.beats ?? []) add(beat.character, { view: "chapter", id: beat.id, title: beatTitle(beat) });
  for (const page of comic.pages) {
    const speakers = new Set(scriptLines(page, rightToLeft(comic)).map(line => normalizeSearchText(line.speaker ?? "")));
    for (const speaker of speakers) add(speaker, { view: "pages", id: page.id, title: page.name });
  }
  return result;
}
