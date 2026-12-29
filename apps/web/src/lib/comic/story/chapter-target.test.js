import { expect, test } from "bun:test";
import { nextBeat } from "@my-better-t-app/backend/story-graph";
import { emptyPlan } from "./plan";
import { appendChapter, resolveChapter } from "./chapter-target";

const series = { _id: "series", title: "L’école", chapterCount: 2 };
const directory = { current: 1, draftKey: "source", links: [], series };
const destination = { source: 1, number: 3, action: "auto", draftKey: "new" };

test("l’atelier ne crée ni doublon de chapitre publié ni brouillon quand seule l’ouverture est demandée", () => {
  expect(resolveChapter(directory, { ...destination, number: 2 }).issue).toContain("indisponible");
  expect(resolveChapter(directory, { ...destination, action: "open" }).issue).toContain("introuvable");
  expect(resolveChapter(directory, { ...destination, source: 3 }).issue).toContain("changé");
  const saved = { ...directory, drafts: [{ projectId: "cloud", draftKey: "same", title: "La fuite" }] };
  expect(resolveChapter(saved, destination).choice.search).toEqual({ projet: "cloud" });
  expect(resolveChapter(saved, { ...destination, action: "create" }).issue).toContain("existe déjà");
  expect(resolveChapter(saved, { ...destination, confirmed: "other" }).issue).toContain("changé");
});

test("l’ajout préserve le scénario, les cartes, le fil principal et les liens déjà présents", () => {
  const thread = { ...emptyPlan.threads[0], id: "original" };
  const existing = { ...emptyPlan, threads: [thread], summary: "Début." };
  existing.beats = [nextBeat(existing, undefined, { id: "a" }), nextBeat(existing, undefined, { id: "b" })];
  existing.links = [{ from: "a", to: "b", relation: "Prépare" }];
  const addition = { ...emptyPlan, summary: "Suite.", beats: [nextBeat(emptyPlan, undefined, { id: "c" })] };
  const next = appendChapter(existing, addition, emptyPlan, 2);
  expect(next.summary).toBe("Début.\n\nSuite.");
  expect(next.beats.slice(0, 2)).toEqual(existing.beats);
  expect(next.links).toEqual(existing.links);
  expect(next.beats.at(-1)).toMatchObject({ id: "c", thread: "original" });
  expect(next.beats.at(-1).x).toBeGreaterThan(0);
  expect(appendChapter(next, addition, emptyPlan, 2)).toBe(next);
  expect(() => appendChapter(existing, { ...addition, beats: [{ ...addition.beats[0], pageId: "source" }] },
    emptyPlan, 2)).toThrow("changé");
});
