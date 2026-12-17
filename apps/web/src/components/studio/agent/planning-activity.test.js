import { afterEach, beforeEach, expect, test } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { PlanningActivity } from "./planning-activity";

let restore;
beforeEach(() => {
  const { window } = new JSDOM("<!doctype html>", { pretendToBeVisual: true });
  const globals = { window, document: window.document, Element: window.Element, HTMLElement: window.HTMLElement };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  restore = () => {
    cleanup();
    window.close();
    Object.assign(globalThis, previous);
  };
});
afterEach(() => restore());

const view = (turn) => createElement(PlanningActivity, { turn });
const step = { tool: "inspectPage", status: "running", startedAt: Date.now() };
const done = { ...step, status: "done", durationMs: 1200 };

test("les étapes apparaissent en direct puis se replient avec les compteurs à la fin de la réponse", async () => {
  const ui = render(view({ status: "planning" }));
  expect(ui.getByRole("status").textContent).toBe("Préparation de la proposition…");
  expect(ui.queryByRole("button")).toBeNull();
  const turn = { status: "planning", calls: 2, tokens: 320, operations: [step] };
  ui.rerender(view(turn));
  const header = ui.getByRole("button");
  expect(header.getAttribute("aria-expanded")).toBe("true");
  expect(ui.getByText("Lecture de la planche…").closest("[data-status]").dataset.status).toBe("running");
  const review = { ...done, tool: "proposeChanges", status: "review", durationMs: 14 };
  ui.rerender(view({ ...turn, partial: "Voici", operations: [done, review], activity: ["Lecture de la planche"] }));
  expect(ui.getByText("Rédaction de la réponse…")).toBeTruthy();
  expect(ui.getAllByText("Lecture de la planche")).toHaveLength(1);
  expect(ui.getByText("1,2 s")).toBeTruthy();
  expect(ui.getByText("Vérification de la proposition · à revoir").closest("[data-status]").dataset.status).toBe("error");
  ui.rerender(view({ ...turn, status: "answered", operations: [done, review] }));
  expect(header.getAttribute("aria-expanded")).toBe("false");
  expect(header.textContent).toBe("2 étapes effectuées · 1 à revoir");
  await act(async () => fireEvent.click(header));
  expect(header.getAttribute("aria-expanded")).toBe("true");
  expect(ui.getByText("320 tokens")).toBeTruthy();
  expect(ui.getByText("2 appels de chat")).toBeTruthy();
});

test("le repli manuel reste en place pendant la préparation, même si d’autres outils démarrent", async () => {
  const ui = render(view({ status: "planning", operations: [step] }));
  const header = ui.getByRole("button");
  await act(async () => fireEvent.click(header));
  ui.rerender(view({ status: "planning", operations: [done, { ...step, tool: "inspectLayer" }] }));
  expect(header.getAttribute("aria-expanded")).toBe("false");
});

test("l’historique associe les anciens libellés aux illustrations sans répéter la génération en cours", async () => {
  const activity = ["Lecture de la planche", "Vérification de la proposition · à revoir"];
  const image = { ...done, tool: "illustration", image: 1 };
  const operations = [image, { ...step, tool: "illustration", image: 2 }];
  const ui = render(view({ status: "drawing", activity, operations, calls: 2 }));
  expect(ui.queryByText("2 appels de chat")).toBeNull();
  await act(async () => fireEvent.click(ui.getByRole("button", { name: "3 étapes effectuées · 1 à revoir" })));
  expect(ui.getByText("Lecture de la planche")).toBeTruthy();
  expect(ui.getByText("Illustration 1")).toBeTruthy();
  expect(ui.queryByText(/Illustration 2/)).toBeNull();
});
