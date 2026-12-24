import { expect, test } from "bun:test";
import { planContextSchema, plotSchema } from "@my-better-t-app/backend/story-plan";
import { adaptWebtoon } from "../adapt-webtoon";
import { newPage, newText } from "../model";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { legacyPlan, planContext } from "./context";
import { arrange, connect, openQuestions, removeBeat } from "./plan";
import { fromPages, patterns, startPattern } from "./templates";
import { wire, zoomCamera } from "./canvas";

test("une trame croisée se range, repère un indice abandonné et conserve les embranchements", () => {
  for (const pattern of patterns) expect(plotSchema.safeParse({ ...startPattern(pattern), summary: "" }).success).toBe(true);
  const plan = { ...startPattern(patterns[0]), summary: "" };
  const [first, obstacle, clue, end] = plan.beats;
  expect(openQuestions(plan)).toHaveLength(0);
  expect(connect(plan, plan.links[0])).toBe(plan);
  expect(connect(plan, { from: first.id, to: first.id, relation: "Puis" })).toBe(plan);
  const missing = removeBeat(plan, end.id);
  expect(openQuestions(missing)).toEqual([clue]);
  expect(missing.links.length).toBe(2);
  const loop = arrange(connect(plan, { from: end.id, to: first.id, relation: "Puis" }));
  expect(new Set(loop.beats.map(b => b.x + "/" + b.y)).size).toBe(4);
  expect(wire(first, obstacle, true).y).not.toBe(wire(obstacle, first, true).y);
  expect(zoomCamera({ x: 10, y: 30, scale: .5 }, 2, { x: 30, y: 50 })).toEqual({ x: -10, y: 10, scale: 1 });
});

test("l’archive conserve les cartes, l’adaptation remappe leurs pages et les textes restent indépendants", async () => {
  const page = { ...newPage("Page 1"), scene: "La gare" };
  const comic = { title: "L’orage", pages: [page], seriesPlot: { ...startPattern(patterns[2]), summary: "Série" } };
  comic.plot = { ...startPattern(patterns[0]) };
  Object.assign(comic.plot, fromPages(comic, comic.plot.threads[0].id));
  const loaded = await decodeComicFile(encodeComicFile(comic));
  expect(loaded.seriesPlot).toEqual(comic.seriesPlot);
  expect(loaded.plot.beats[0].pageId).toBe(page.id);
  const webtoon = adaptWebtoon(loaded, "whole");
  expect(webtoon.plot.beats[0].pageId).toBe(webtoon.pages[0].id);
  expect(webtoon.pages[0].scene).toBe("La gare");
  expect(page.layers).toHaveLength(0);
});

test("la demande cible les bons niveaux sans dévoiler les scènes futures ou les dialogues masqués", () => {
  const pages = [1, 2, 3].map(i => ({ ...newPage("Page " + i), scene: ["Une lettre", "La fuite", "Le coupable"][i - 1] }));
  pages[1].layers = [
    { ...newText(pages[1], "bubble"), speaker: "Lou", text: "Viens !" },
    { ...newText(pages[1], "text"), hidden: true, text: "Caché" },
  ];
  const comic = { title: "Le quai", pages, scenario: "Rattraper le train." };
  comic.plot = { threads: [{ id: "p", name: "Fil principal", color: "coral" }], ...fromPages(comic, "p") };
  const series = { title: "L’écluse", chapter: 2, plan: { ...startPattern(patterns[1]), summary: "La guerre des eaux." } };
  series.plan.beats.forEach((b, i) => { b.chapter = i + 1; });
  const result = planContext(comic, pages[0], series, "Revois le scénario de la page 2.");
  expect(planContextSchema.parse(result).series).toContain("L’épreuve");
  expect(result.series).not.toContain("La conséquence");
  expect(result.chapter).toContain("Rattraper le train");
  expect(result.chapter).toContain("Une lettre → Puis → La fuite");
  expect(result.pages).toContain("Lou — Viens !");
  expect(JSON.stringify(result)).not.toContain("Caché");
  expect(JSON.stringify(result)).not.toContain("Le coupable");
  expect(planContext(comic, pages[0], series, "Change la couleur du calque")).toBeUndefined();
  const whole = planContext(comic, pages[0], series, "Vérifie la cohérence de la série");
  expect(whole.series).toContain("La conséquence");
  expect(whole.pages).toContain("Le coupable");
  expect(legacyPlan(whole, 800).length).toBeLessThanOrEqual(800);
  expect(legacyPlan(whole, 20)).toBe("");
  const origin = series.plan.beats[1];
  origin.chapter = undefined;
  comic.plot.beats[1].seriesBeatId = origin.id;
  expect(planContext(comic, pages[0], series, "Revois la séquence n° 2.").series).toContain(origin.title);
  expect(planContext(comic, pages[0], series, "Revois la page 1.").series).not.toContain(origin.title);
});
