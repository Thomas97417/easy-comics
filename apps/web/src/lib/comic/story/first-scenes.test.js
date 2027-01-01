import { expect, test } from "bun:test";
import { maxComicPages } from "@my-better-t-app/backend/comic-file";
import { newPage, newPanel } from "../model";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { blankComic } from "../webtoon";
import { firstScenes } from "./first-scenes";
import { emptyPlan } from "./plan";

test("le découpage conserve la première séquence, le texte du scénario et les fils du projet", async () => {
  const scenario = "  Au port.\r\nIl pleut.\r\n  \r\n\r\nUne sirène.\r\n";
  const threads = [...emptyPlan.threads, { id: "piste", name: "Une piste", color: "mint" }];
  const original = { ...blankComic(true), scenario, plot: { threads, beats: [], links: [] } };
  const proposal = firstScenes(original);
  expect(proposal.count).toBe(2);
  const comic = await decodeComicFile(encodeComicFile(proposal.create("piste")));
  expect(comic.scenario).toBe(scenario);
  expect(comic.pages[0].id).toBe(original.pages[0].id);
  expect(comic.pages.map(p => p.name)).toEqual(["Séquence 1", "Séquence 2"]);
  expect(comic.pages.map(p => p.scene)).toEqual(["Au port.\r\nIl pleut.", "Une sirène."]);
  expect(comic.plot.threads).toEqual(threads);
  expect(comic.plot.beats.map(beat => beat.title)).toEqual(["Au port.", "Une sirène."]);
  expect(comic.plot.beats.every(beat => beat.thread === "piste")).toBe(true);
  expect(original.pages).toHaveLength(1);
  expect(original.pages[0].scene).toBeUndefined();
});

test("une idée reste sur une seule planche et les réglages du projet sont conservés", () => {
  const first = newPage("Prologue", { width: 900, height: 900 });
  const original = { title: "L’aube", targetSeries: "serie", pages: [first], scenario: "Sur la banquise." };
  const one = firstScenes(original).create("main");
  expect(one).toMatchObject({ ...original, pages: [{ ...first, scene: original.scenario }] });
  const two = firstScenes({ ...original, scenario: "Au port.\n\nÀ bord." }).create("main");
  expect(two.pages[1]).toMatchObject({ width: 900, height: 900 });
  expect(two.plot.beats.map(beat => beat.pageId)).toEqual(two.pages.map(p => p.id));
});

test("le découpage ne remplace jamais les notes, les planches, les dessins ou les cartes existantes", () => {
  const comic = { ...blankComic(), scenario: "Une nuit." };
  const [page] = comic.pages;
  const { plot } = firstScenes(comic).create("main");
  expect(firstScenes({ ...comic, plot })).toBeUndefined();
  expect(firstScenes({ ...comic, pages: [page, newPage("Fin")] })).toBeUndefined();
  expect(firstScenes({ ...comic, pages: [{ ...page, scene: "La gare" }] })).toBeUndefined();
  expect(firstScenes({ ...comic, pages: [{ ...page, layers: [newPanel(page)] }] })).toBeUndefined();
  expect(firstScenes({ ...comic, scenario: " \r\n\n " })).toBeUndefined();
});

test("la limite de pages est vérifiée avant la création des cartes", () => {
  const comic = { ...blankComic(), scenario: Array(maxComicPages).fill("a").join("\n\n") };
  expect(firstScenes(comic).count).toBe(maxComicPages);
  const overflow = firstScenes({ ...comic, scenario: comic.scenario + "\n\nb" });
  expect(overflow.error).toContain(String(maxComicPages));
  expect(overflow.create).toBeUndefined();
});
