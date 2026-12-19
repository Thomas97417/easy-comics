import { expect, test } from "bun:test";
import { contextSchema } from "@my-better-t-app/backend/agent/commands";
import { validatePlan } from "@my-better-t-app/backend/agent/validate";
import { doubleLobes, lobeDistance, lobeJunction } from "../bubbles/double-geometry";
import { bubbleLayout } from "../bubbles/layout";
import { newBubble } from "../bubbles/presets";
import { bubbleTailBase, tailCoordinates } from "../bubbles/tail-base";
import { newPage, newText } from "../model";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { compose } from "./compose";
import { readProject } from "./project";
import { describeLettering } from "./storyboard-content";

const page = { ...newPage("Test"), id: "p" };
const comic = { title: "Test", pages: [page] };
const scope = { active: page.id, selection: [] };
const bounds = { x: 200, y: 120, width: 360, height: 320 };
const plan = (...commands) => ({ message: "Lettrage", commands: commands.map(c => ({ pageId: page.id, ...c })) });
const update = (id, patch) => ({ tool: "updateLayer", id, patch });
const add = { tool: "addBubble", id: "a", preset: "manga", text: "Encore ?", bounds };
const mangaPoints = [[0, 0], [1, 0], [1, .25], [.35, .25], [.35, .75], [1, .75], [1, 1], [0, 1]]
  .map(([x, y]) => ({ x, y, corner: true }));
const run = (base, ...commands) => compose(base, scope, plan(...commands), new Map()).comic;
const read = project => contextSchema.parse(readProject(project, project.pages[0], new Set())).layers[0];

test("le détail de la proposition identifie une retouche sans texte ni changement de modèle", () => {
  expect(describeLettering({ bubbleStyle: { relief: 0, mangaPoints } })).toBe("Tracé manga de 8 points · Relief du tracé 0 %");
  expect(describeLettering({ font: "kalam", secondFontSize: 24 })).toBe("Kalam · 2ᵉ réplique à 24 px");
});

test("le tracé manga, les angles et l’encre passent de l’aperçu au projet puis à l’agent", async () => {
  const request = plan({ ...add, font: "patrick-hand", bubbleStyle: { mangaPoints: [...mangaPoints].reverse(), relief: 0 } },
    update(add.id, { preset: "pencil", bubbleTail: { anchor: { x: .35, y: .5 } } }));
  const preview = compose(comic, scope, request, new Map(), true);
  expect(page.layers).toHaveLength(0);
  const applied = compose(comic, scope, request, new Map(), false, preview);
  expect(applied.comic).toEqual(preview.comic);
  const saved = await decodeComicFile(encodeComicFile(applied.comic));
  const snapshot = read(saved);
  expect(snapshot.font).toBe("patrick-hand");
  expect(snapshot.bubbleStyle).toMatchObject({ shape: "manga", outline: "pencil", relief: 0 });
  expect(snapshot.bubbleStyle.mangaPoints).toHaveLength(8);
  expect(snapshot.bubbleStyle.mangaPoints[3].corner).toBe(true);
  expect(snapshot.bubbleTail.anchor.x).toBeCloseTo(.35, 6);
  expect(snapshot.bubbleTail.anchor.y).toBeCloseTo(.5, 6);
  const legacy = readProject(saved, saved.pages[0], new Set(), true, false).layers[0];
  expect(legacy.bubbleStyle).toBeUndefined();
  expect(legacy.bubbleTail.anchor).toBeUndefined();
  const adjusted = run(saved, update(snapshot.id, { bubbleStyle: { relief: 80 } }));
  expect(read(adjusted).bubbleStyle.mangaPoints).toEqual(snapshot.bubbleStyle.mangaPoints);
  const reset = run(adjusted, update(snapshot.id, { bubbleStyle: { resetManga: true } }));
  expect(read(reset).bubbleStyle.mangaPoints).toBeUndefined();
  expect(read(reset).text).toBe(add.text);
});

test("faire tourner une queue conserve sa forme, même sur une bulle déjà transformée", () => {
  const base = { ...newBubble(page, "manga"), flipX: true, rotation: 28 };
  const initial = { ...comic, pages: [{ ...page, layers: [base] }] };
  const vector = layer => {
    const layout = bubbleLayout(layer);
    return tailCoordinates(bubbleTailBase(layout), layout.tipOnLayer);
  };
  const prior = vector(base);
  for (const bubbleTail of [{ tailSide: "left", tailPosition: 37 }, { anchor: { x: 0, y: .37 } }]) {
    const next = run(initial, update(base.id, { bubbleTail })).pages[0].layers[0];
    expect(next.bubbleStyle.tailSide).toBe("left");
    expect(next.bubbleStyle.tailInsetSide).toBe("bottom");
    expect(vector(next).along).toBeCloseTo(prior.along, 6);
    expect(vector(next).outward).toBeCloseTo(prior.outward, 6);
  }
});

test("la seconde réplique change de taille et de position, sans déplacer la première ni rompre la jonction", () => {
  const base = run(comic, { ...add, preset: "double", text: "Attends…\n\nQuoi ?", fontSize: 32, secondFontSize: 22 });
  const a = read(base);
  expect(a).toMatchObject({ secondFontSize: 22, bubbleStyle: { readingOrder: "reverse" } });
  const changed = run(base, update(a.id, { secondFontSize: 18, bubbleStyle: { secondBounds: { x: -.8, width: .43, height: .64 } } }));
  const lobes = project => {
    const layer = project.pages[0].layers[0];
    const { box, style } = bubbleLayout(layer);
    return doubleLobes({ ...box, x: box.x + layer.x, y: box.y + layer.y }, style);
  };
  const before = lobes(base), after = lobes(changed);
  for (const key of ["x", "y", "width", "height"]) expect(after[0][key]).toBeCloseTo(before[0][key], 6);
  expect(after[1].width).toBeLessThan(before[1].width);
  for (const half of after) expect(lobeDistance(half, lobeJunction(after))).toBeLessThan(1);
  const b = read(changed);
  expect(b).toMatchObject({ fontSize: 32, secondFontSize: 18, text: a.text });
  const swap = run(changed, update(a.id, { secondFontSize: "shared", bubbleStyle: { readingOrder: "forward" } }));
  expect(read(swap)).toMatchObject({ text: a.text, secondFontSize: "shared", bubbleStyle: {
    readingOrder: "forward", firstBounds: b.bubbleStyle.secondBounds, secondBounds: b.bubbleStyle.firstBounds,
  } });
});

test("les contraintes des bulles s’appliquent en simulation dans l’ordre des commandes", () => {
  const text = newText(page, "text");
  const ctx = readProject(comic, { ...page, layers: [text] }, new Set());
  const check = (...steps) => validatePlan(plan(...steps), ctx);
  expect(() => check(update(text.id, { bubbleStyle: { outline: "pencil" } }))).toThrow();
  expect(() => check({ ...add, secondFontSize: 24 })).toThrow("double bulle");
  expect(() => check({ ...add, bubbleStyle: { mangaPoints: mangaPoints.slice(0, 2) } })).toThrow();
  expect(() => check({ ...add, bubbleStyle: { mangaPoints: [mangaPoints[0], mangaPoints[6], mangaPoints[1], mangaPoints[7]] } })).toThrow();
  expect(() => check(add, update("a", { preset: "double" }), update("a", { bubbleStyle: { mangaPoints } }))).toThrow("Manga");
  expect(() => check(add, update("a", { bubbleTail: { anchor: { x: 0, y: .2 }, tailSide: "left" } }))).toThrow();
  expect(check(add, update("a", { preset: "double" }), update("a", { secondFontSize: 22 })).drawings).toEqual([]);
});
