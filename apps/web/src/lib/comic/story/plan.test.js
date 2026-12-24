import { expect, test } from "bun:test";
import { planContextSchema, plotSchema } from "@my-better-t-app/backend/story-plan";
import { adaptWebtoon } from "../adapt-webtoon";
import { newPage, newText } from "../model";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { legacyPlan, planContext } from "./context";
import { arrange, connect, nextBeat, openQuestions, removeBeat } from "./plan";
import { fromPages, patterns, startPattern } from "./templates";
import { frameBeats, transformCard, wire, zoomCamera } from "./canvas";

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

test("les quatre coins conservent le coin opposé, même à la taille minimale", () => {
  const beat = { x: 25, y: 35, width: 300, height: 200 };
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const box = transformCard(beat, { x: -500 * x, y: -500 * y }, { x, y });
    expect(box).toMatchObject({ width: 160, height: 110 });
    expect(box.x + (x < 0 ? box.width : 0)).toBe(x < 0 ? 325 : 25);
    expect(box.y + (y < 0 ? box.height : 0)).toBe(y < 0 ? 235 : 35);
  }
});

test("les dimensions guident les liens, le cadrage, le rangement et la création de la suite", () => {
  const plan = { ...startPattern(patterns[0]), summary: "" };
  Object.assign(plan.beats[0], { width: 420, height: 300 });
  Object.assign(plan.beats[2], { width: 480, height: 250 });
  const sorted = arrange(plan);
  const [first, obstacle, clue, end] = sorted.beats;
  expect(obstacle.x).toBe(524);
  expect(end.x).toBe(1108);
  expect(clue.y).toBe(368);
  expect(wire(first, obstacle).path).toStartWith("M420 150 ");
  expect(wire(first, obstacle).labelFits).toBe(true);
  expect(wire({ ...first, width: 470 }, obstacle).labelFits).toBe(false);
  expect(wire(obstacle, clue).path).toEndWith("764 368");
  expect(frameBeats([first], { width: 290, height: 555 }).scale).toBe(.5);
  expect(nextBeat({ ...plan, beats: [first] }, first).x).toBe(524);
  expect(nextBeat(sorted, first).y).toBe(202);
  expect(plotSchema.safeParse(sorted).success).toBe(true);
  expect(plotSchema.safeParse({ ...sorted, beats: sorted.beats.map(b => ({ ...b, width: -1 })) }).success).toBe(false);
});

test("l’archive conserve les cartes, l’adaptation remappe leurs pages et les textes restent indépendants", async () => {
  const page = { ...newPage("Page 1"), scene: "La gare" };
  const comic = { title: "L’orage", pages: [page], seriesPlot: { ...startPattern(patterns[2]), summary: "Série" } };
  comic.plot = { ...startPattern(patterns[0]) };
  Object.assign(comic.plot, fromPages(comic, comic.plot.threads[0].id));
  Object.assign(comic.plot.beats[0], { width: 320, height: 250 });
  const loaded = await decodeComicFile(encodeComicFile(comic));
  expect(loaded.seriesPlot).toEqual(comic.seriesPlot);
  expect(loaded.plot.beats[0].pageId).toBe(page.id);
  expect(loaded.plot.beats[0]).toMatchObject({ width: 320, height: 250 });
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
