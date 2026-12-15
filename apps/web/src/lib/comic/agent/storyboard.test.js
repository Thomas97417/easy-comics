import { expect, test } from "bun:test";
import { revisePlan } from "@my-better-t-app/backend/agent/validate";
import { layoutPanels, newPage, newPanel, newText } from "../model";
import { organizeStoryboard } from "./storyboard";

const create = { tool: "createPage", pageId: "p5", name: "Page 5", width: 1000, height: 1400 };
const grid = {
  tool: "createLayout", layout: "grid", pageId: "p5",
  frames: ["a", "b", "c", "d"].map((id) => ({ id })),
};
const image = (id, pageId = "p5") => ({ tool: "generateImage", pageId, id, prompt: "Scène " + id });
const bubble = (id, x, y) => ({
  tool: "addBubble", pageId: "p5", id, preset: "dialogue", text: "Réplique " + id,
  bounds: { x, y, width: 180, height: 90 },
});

test("découpage par planche et case, sans renuméroter les fichiers ou les modifications", () => {
  const commands = [
    create, grid, image("b"),
    { ...create, pageId: "p6", name: "Page 6" },
    { ...image("suite", "p6"), bounds: { x: 100, y: 100, width: 800, height: 600 } },
    image("a"), bubble("dialogue", 600, 800),
    { tool: "groupLayers", id: "g1", pageId: "p5", name: "Le conduit", ids: ["a", "dialogue"] },
    bubble("fin", 660, 780),
  ];
  const [first, second] = organizeStoryboard(commands, []);
  expect(first.name).toBe("Page 5");
  expect(second.nameIndex).toBe(3);
  expect(first.sections.map((section) => section.number)).toEqual([1, 2, 3, 4]);
  expect(first.sections[0].group.name).toBe("Le conduit");
  expect(first.sections[0].steps.map((s) => s.index)).toEqual([5, 6]);
  expect(first.sections[0].steps[0].illustration).toBe(3);
  expect(first.sections[1].steps[0].illustration).toBe(1);
  expect(first.sections[2].steps).toEqual([]);
  expect(first.sections[3].steps[0].command.id).toBe("fin");
  expect(second.sections[0].steps[0].illustration).toBe(2);

  const revised = revisePlan({ message: "Suite", commands }, [
    { index: first.sections[0].steps[1].index, value: "Qui est là ?" },
    { index: second.nameIndex, value: "La fuite" },
  ]);
  expect(revised.commands[6].text).toBe("Qui est là ?");
  expect(revised.commands[3].name).toBe("La fuite");
  expect(commands[6].text).toBe("Réplique dialogue");
});

test("les cases reprennent les dimensions du canevas et le lettrage suit sa position finale", () => {
  const original = { ...newPage("Planche en cours"), id: "p5" };
  const [page] = organizeStoryboard([
    grid, bubble("a1", 60, 120), bubble("a2", 405, 100),
    { tool: "updateLayer", pageId: "p5", id: "a1", patch: { x: 620 } },
  ], [original]);
  expect(page.name).toBe(original.name);
  expect(page.nameIndex).toBeUndefined();
  layoutPanels(original, "grid").forEach(({ x, y, width, height }, index) => {
    expect(page.sections[index].bounds).toEqual({ x, y, width, height });
  });
  expect(page.sections[1].steps.map((s) => s.command.id)).toEqual(["a1", "a1"]);
  expect(page.sections[4].number).toBeUndefined();
  expect(page.sections[4].steps[0].command.id).toBe("a2");
});

test("les groupes indépendants restent lisibles et les positions ambiguës restent au niveau de la planche", () => {
  const bounds = { x: 20, y: 20, width: 400, height: 300 };
  const [page] = organizeStoryboard([
    create, { ...grid, layout: "custom", frames: [{ id: "a", bounds }, { id: "b", bounds }] },
    bubble("title", 30, 30), bubble("subtitle", 40, 100), bubble("caption", 60, 80),
    { tool: "groupLayers", pageId: "p5", id: "titles", ids: ["title", "subtitle"], name: "Titres" },
    { tool: "groupLayers", pageId: "p5", id: "all", ids: ["a", "b", "titles"], name: "Ouverture" },
  ], []);
  const [, , titles, group, other] = page.sections;
  expect(titles.group.name).toBe("Titres");
  expect(titles.steps.map((s) => s.command.id)).toEqual(["title", "subtitle"]);
  expect(group.members).toEqual(["Case 1", "Case 2", "Titres"]);
  expect(other.steps.map((s) => s.command.id)).toEqual(["caption"]);
});

test("le plan identifie les calques existants et reste consultable après suppression de la planche", () => {
  const page = { ...newPage("Page 5"), id: "p5" };
  page.layers = [{ ...newPanel(page), id: "a" }, { ...newText(page, "text"), id: "t", name: "Légende" }];
  const commands = [
    image("a"),
    { tool: "updateLayer", pageId: page.id, id: "t", patch: { text: "Dans la soute" } },
    { tool: "groupLayers", pageId: page.id, id: "g", ids: ["a", "t"], name: "Soute" },
  ];
  const [section] = organizeStoryboard(commands, [page])[0].sections;
  expect(section.bounds.width).toBe(page.layers[0].width);
  expect(section.steps[1].target).toBe("Légende");
  const [missing] = organizeStoryboard(commands, []);
  expect(missing.size).toBeUndefined();
  expect(missing.sections[0].steps).toHaveLength(2);
});
