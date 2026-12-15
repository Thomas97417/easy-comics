import { expect, test } from "bun:test";
import { contextSchema } from "@my-better-t-app/backend/agent/commands";
import { bubbleLayout, bubblePointOnLayer } from "../bubbles/layout";
import { classicBubbleStyle } from "../bubbles/style";
import { rotate } from "../geometry";
import { newPage, newText } from "../model";
import { compose } from "./compose";
import { readProject } from "./project";

function plan(commands) {
  return { message: "Proposition", commands };
}

test("autorise les calques hors sélection et refuse les parents verrouillés et les commandes étrangères", () => {
  const page = newPage("Page 1");
  const bubble = newText(page, "bubble");
  const text = newText(page, "text");
  page.layers = [{ kind: "group", id: "parent", locked: false, name: "Groupe", layers: [bubble] }, text];
  const tail = { tailShape: "curved", target: { x: 10, y: 30 } };
  const apply = (selection, patch = { bubbleTail: tail }, id = bubble.id) =>
    compose(
      { title: "Test", pages: [page] },
      { active: page.id, selection },
      plan([{ tool: "updateLayer", id, pageId: page.id, patch }]),
      new Map(),
    );
  expect(apply([]).modifiedLayers.ids.has(bubble.id)).toBe(true);
  expect(apply([text.id]).modifiedLayers.ids.has(bubble.id)).toBe(true);
  expect(() => apply([bubble.id], { locked: false })).toThrow();
  expect(() => apply([bubble.id], { source: "https://example.com" })).toThrow();
  expect(() => apply([text.id], { bubbleTail: tail }, text.id)).toThrow("Découpage");
  expect(() => apply([bubble.id], { bubbleTail: { target: { x: 101, y: 20 } } })).toThrow();
  expect(() => apply([bubble.id], { bubbleTail: { tailShape: "none", target: tail.target } })).toThrow(
    "queue visible",
  );
  page.layers[0].locked = true;
  expect(() => apply([bubble.id])).toThrow("verrous");
  expect(() => apply(["parent", bubble.id])).toThrow("verrous");
});

test("les six réglages de queue sont éditables et visibles dans le contexte de la bulle", () => {
  const page = newPage("Page 1");
  const style = { ...classicBubbleStyle, shape: "oval", tailLength: 24 };
  const bubble = { ...newText(page, "bubble"), bubbleStyle: style };
  page.layers = [bubble];
  const comic = { title: "Test", pages: [page] };
  const bubbleTail = {
    tailShape: "lightning", tailSide: "left", tailPosition: 42, tailWidth: 18, tailTip: -25, tailReach: 65,
  };
  const { comic: result } = compose(
    comic,
    { active: page.id, selection: [bubble.id] },
    plan([{ tool: "updateLayer", id: bubble.id, pageId: page.id, patch: { bubbleTail } }]),
    new Map(),
  );
  const updated = result.pages[0].layers[0];
  expect(updated).toEqual({ ...bubble, bubbleStyle: { ...style, ...bubbleTail } });
  const context = contextSchema.parse(readProject(result, result.pages[0], new Set([bubble.id])));
  expect(context.layers[0].bubbleTail).toEqual(bubbleTail);
});

test("la pointe atteint un point de la planche après le déplacement et la symétrie de la bulle", () => {
  const page = newPage("Page 1", { width: 1000, height: 1400 });
  const bubble = newText(page, "bubble");
  page.layers = [bubble];
  const patch = {
    x: 280, y: 360, width: 240, height: 120, rotation: 90, flipX: true, flipY: true,
    preset: "thought",
    bubbleTail: { target: { x: 48, y: 42 }, tailWidth: 17 },
  };
  const { pages } = compose(
    { title: "Test", pages: [page] },
    { active: page.id, selection: [bubble.id] },
    plan([{ tool: "updateLayer", id: bubble.id, pageId: page.id, patch }]),
    new Map(),
  );
  const updated = pages[0].layers[0];
  expect(updated.bubbleStyle).toMatchObject({ shape: "cloud", tailShape: "dots", tailSide: "left", tailWidth: 17 });
  const { tip, transform } = bubbleLayout(updated);
  const point = bubblePointOnLayer(tip, transform);
  const offset = rotate({ x: updated.width / 2 - point.x, y: updated.height / 2 - point.y }, updated.rotation);
  expect(updated.x + updated.width / 2 + offset.x).toBeCloseTo(480);
  expect(updated.y + updated.height / 2 + offset.y).toBeCloseTo(588);
});

test("les limites s’appliquent aussi à une proposition prévisualisée", () => {
  const page = newPage("Page 1");
  const scope = { active: page.id, selection: [] };
  const comic = { title: "Test", pages: [page] };
  const cmds = Array.from({ length: 17 }, (_, i) => ({
    tool: "generateImage",
    pageId: page.id,
    id: "i" + i,
    prompt: "Ciel",
    bounds: { x: 0, y: 0, width: 500, height: 300 },
  }));
  expect(() => compose(comic, scope, plan(cmds), new Map(), true)).toThrow("seize");
  expect(() =>
    compose(
      comic,
      scope,
      plan(
        Array.from({ length: 5 }, (_, i) => ({
          tool: "createPage",
          pageId: "p" + i,
          name: "Page",
          width: 1000,
          height: 1400,
        })),
      ),
      new Map(),
    ),
  ).toThrow("quatre");
  expect(() => compose(comic, scope, plan([{ tool: "deletePage", pageId: page.id }]), new Map())).toThrow();
  const full = { ...comic, pages: [page, ...Array.from({ length: 99 }, () => newPage("Suite"))] };
  expect(() =>
    compose(
      full,
      scope,
      plan([{ tool: "createPage", pageId: "new", name: "Suite", width: 800, height: 900 }]),
      new Map(),
    ),
  ).toThrow();
  const chunk = new Blob([new Uint8Array(1024 * 1024)]);
  const tooBig = new Blob(Array(80).fill(chunk), { type: "image/png" });
  expect(() => compose(comic, scope, plan([cmds[0]]), new Map([["i0", tooBig]]))).toThrow("80 Mio");
  expect(page.layers).toHaveLength(0);
});

test("une mise en page personnalisée respecte les autres pages et le cadrage d’une case", () => {
  const page = newPage("Ouverture");
  const untouched = newPage("Page 27");
  const comic = { title: "Test", pages: [page, untouched] };
  const scope = { active: page.id, selection: [] };
  const bounds = { x: 10, y: 30, width: 500, height: 350 };
  const imagePlacement = { x: -40, y: 0, width: 560, height: 350 };
  const commands = [
    { tool: "createLayout", pageId: page.id, layout: "custom", frames: [{ id: "p", bounds }] },
    { tool: "generateImage", pageId: page.id, id: "p", prompt: "Un sentier" },
    { tool: "updateLayer", pageId: page.id, id: "p", patch: { imagePlacement } },
  ];
  const result = compose(comic, scope, plan(commands), new Map([["p", new Blob(["png"])]]));
  expect(result.pages).toHaveLength(1);
  expect(result.pages[0].layers[0]).toMatchObject({ ...bounds, imagePlacement, kind: "image" });
  expect(result.comic.pages[1]).toBe(untouched);
  bounds.width = 2000;
  expect(() => compose(comic, scope, plan(commands), new Map(), true)).toThrow("Découpage");
});

test("une page proposée reste applicable après le retrait d’une page de contexte intacte", () => {
  const source = newPage("Ouverture");
  const remaining = newPage("Interlude");
  const comic = { title: "Test", pages: [source, remaining] };
  const scope = { active: source.id, selection: [] };
  const create = { tool: "createPage", pageId: "suite", name: "Suite", width: 800, height: 900 };
  const refinement = { ...comic, pages: [remaining] };
  const original = compose(comic, scope, plan([create]), new Map());
  const rebased = compose(refinement, scope, plan([create]), new Map(), false, original);

  expect(rebased.comic.pages[0]).toBe(remaining);
  expect(rebased.comic.pages[1]).toEqual(original.pages[0]);
  const edit = { tool: "addText", pageId: source.id, id: "legende", text: "Arrivée", bounds: { x: 0, y: 0, width: 200, height: 100 } };
  expect(() => compose(refinement, scope, plan([edit]), new Map())).toThrow("La page ciblée");
});
