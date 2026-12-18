import { expect, test } from "bun:test";
import { contextSchema } from "@my-better-t-app/backend/agent/commands";
import { frameGuide } from "@my-better-t-app/backend/agent/composition";
import { reviewPlan } from "@my-better-t-app/backend/agent/review";
import { newPanel } from "../model";
import { blankComic, coverPage, newSequence } from "../webtoon";
import { compose } from "./compose";
import { readProject } from "./project";
import { organizeStoryboard } from "./storyboard";
import { describePageSettings } from "./storyboard-content";

const edit = (page, patch) => ({ tool: "updatePage", pageId: page.id, patch });
const plan = (...commands) => ({ message: "Réglages", commands });
const apply = (comic, value, previous) =>
  compose(comic, { active: comic.pages[0].id, selection: [] }, value, new Map(), false, previous);

test("papier, marge et format précèdent la mise en page, jusque dans un aperçu partiel", () => {
  const comic = blankComic();
  const page = comic.pages[0];
  page.layers.push({ ...newPanel(page), locked: true });
  const context = contextSchema.parse(readProject(comic, page, new Set()));
  expect(context.pages[0].background).toBe("#ffffff");
  const patch = { name: "Crépuscule", background: "#fdf4dd", margin: 60, width: 1400, height: 1000 };
  const proposal = plan(edit(page, patch),
    { tool: "createLayout", pageId: page.id, layout: "split", frames: [{ id: "a" }, { id: "b" }] });
  const [sheet] = organizeStoryboard(proposal.commands, comic.pages);
  expect(sheet.size).toEqual({ width: 1400, height: 1000 });
  expect(sheet.sections.at(-1).steps[0].index).toBe(0);
  const full = apply(comic, proposal);
  const rendered = full.pages[0];
  expect(rendered).toMatchObject(patch);
  expect(rendered.layers[0]).toBe(page.layers[0]);
  expect(rendered.layers[1]).toMatchObject({ x: 60, y: 60, height: 880 });
  expect(rendered.layers[2]).toMatchObject(sheet.sections[1].bounds);
  expect(frameGuide(proposal, context).find(frame => frame.id === "b")).toMatchObject(sheet.sections[1].bounds);
  const partial = reviewPlan(proposal, page, ["frame:a"]);
  expect(apply(comic, partial.plan).pages[0].layers[1]).toMatchObject(sheet.sections[1].bounds);
  const excluded = reviewPlan(proposal, page, ["0"]);
  expect(apply(comic, excluded.plan).pages[0].layers[1].x).toBe(45);
  expect(page.layers).toHaveLength(1);
  expect(page.background).toBe("#ffffff");
});

test("le webtoon conserve ses calques, son rythme et la couverture même en recalculant l’aperçu", () => {
  const comic = blankComic(true);
  const page = comic.pages[0];
  page.gapAfter = 720;
  const patch = { height: 2650, background: "#18142e", gapAfter: 0, margin: 0 };
  const next = { tool: "createPage", pageId: "fin", name: "Fin", width: 1080, height: 2200,
    gapAfter: 1200, background: "#ffeeaa", margin: 25, cover: true, coverOffset: 300 };
  const proposal = plan(edit(page, patch), next);
  const first = apply(comic, proposal);
  const { comic: result } = apply(comic, proposal, first);
  expect(result.pages[0]).toMatchObject(patch);
  expect(result.pages[0].layers).toBe(page.layers);
  expect(page.gapAfter).toBe(720);
  expect(result.coverPageId).toBe(first.pageIds.get("fin"));
  expect(coverPage(result).id).toBe(result.pages[1].id);
  expect(result.pages[1]).not.toHaveProperty("tool");
  expect(result.pages[1]).not.toHaveProperty("cover");
  const context = contextSchema.parse(readProject(result, result.pages[0], new Set()));
  expect(context.coverPageId).toBe(result.pages[1].id);
  expect(context.pages[1]).toMatchObject({ gapAfter: 1200, background: "#ffeeaa", margin: 25, coverOffset: 300 });
  const legacy = readProject(result, result.pages[0], new Set(), false);
  expect(legacy).not.toHaveProperty("coverPageId");
  expect(legacy.pages[1]).toEqual({ id: result.coverPageId, name: "Fin", width: 1080, height: 2200, gapAfter: 1200 });
  expect(describePageSettings(patch)).toContain("0 px (Aucun)");
  expect(describePageSettings(next)).toContain("1200 px (Révélation)");
});

test("les nouvelles dimensions bornent le recadrage et la marge sans autoriser une autre séquence", () => {
  const comic = blankComic(true);
  comic.pages.push(newSequence(1));
  const [page, other] = comic.pages;
  page.coverOffset = 200;
  page.margin = 120;
  expect(apply(comic, plan(edit(page, { height: 95 }))).pages[0]).toMatchObject({ height: 95, margin: 47, coverOffset: 0 });
  expect(() => apply(comic, plan(edit(other, { gapAfter: 100 })))).toThrow();
  for (const patch of [{ width: 900 }, { height: 0 }, { height: 4001 }, { height: 90, margin: 45 },
    { gapAfter: 1601 }, { gapAfter: -1 }, { coverOffset: 409 }, { background: "blue" }, { name: " " }, {}]) {
    expect(() => apply(comic, plan(edit(page, patch)))).toThrow();
  }
  const boards = blankComic();
  for (const patch of [{ height: 199 }, { width: 4001 }, { margin: 500 }, { gapAfter: 0 }, { cover: true }, { coverOffset: 0 }]) {
    expect(() => apply(boards, plan(edit(boards.pages[0], patch)))).toThrow();
  }
});
