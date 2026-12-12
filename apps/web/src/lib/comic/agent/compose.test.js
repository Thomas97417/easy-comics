import { expect, test } from "bun:test";
import { newPage, newText } from "../model";
import { compose } from "./compose";

function plan(commands) {
  return { message: "Proposition", commands };
}

test("refuse les commandes hors sélection, les parents verrouillés et les commandes étrangères", () => {
  const page = newPage("Page 1");
  const text = newText(page, "text");
  page.layers = [{ kind: "group", id: "parent", locked: false, name: "Groupe", layers: [text] }];
  const apply = (selection, patch = { text: "Salut" }) =>
    compose(
      { title: "Test", pages: [page] },
      { active: page.id, selection },
      plan([{ tool: "updateLayer", id: text.id, pageId: page.id, patch }]),
      new Map(),
    );
  expect(() => apply([])).toThrow("Sélectionnez");
  expect(() => apply([text.id], { locked: false })).toThrow();
  expect(() => apply([text.id], { source: "https://example.com" })).toThrow();
  page.layers[0].locked = true;
  expect(() => apply([text.id])).toThrow("verrous");
  expect(() => apply(["parent", text.id])).toThrow("verrous");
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
