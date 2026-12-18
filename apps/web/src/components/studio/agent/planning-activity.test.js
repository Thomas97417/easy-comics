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

test("le premier appel en cours attend un montant et le chat affiche le cumul dès sa réception", () => {
  const live = (amount, known) => view({ status: "planning", calls: 1, costs: { chat: { amount, known }, images: [] } });
  const ui = render(live(0, false));
  expect(ui.container.textContent).not.toContain("Non communiqué");
  ui.rerender(live(0.0025, true));
  expect(ui.getByText("Chat").closest('[data-slot="trace-line"]').textContent).toMatch(/0,0025\s\$US/);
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

test("les coûts distinguent abonnement, prix manquant, tarif nul et reprise partiellement chiffrée", async () => {
  const operations = [1, 2, 3].map((image) => ({ ...done, tool: "illustration", image }));
  const costs = {
    chat: "included",
    images: [{ amount: 0, known: false }, { amount: 0, known: true }, { amount: 0.04, known: false }],
  };
  const ui = render(view({ status: "ready", operations, costs, calls: 1, spent: 0.04, costKnown: false }));
  await act(async () => fireEvent.click(ui.getByRole("button")));
  const row = (label) => ui.getByText(label).closest('[data-slot="trace-line"]').textContent;
  expect(row("Chat")).toContain("Inclus avec Trame");
  expect(row("Illustration 1")).toContain("Non communiqué");
  expect(row("Illustration 2")).toMatch(/0,00\s\$US/);
  expect(row("Illustration 3")).toMatch(/0,04\s\$US \(partiel\)/);
});

test("une ancienne demande garde son total sans ventiler le tarif estimé entre les illustrations", async () => {
  const ui = render(view({
    status: "applied", spent: 0.11, costKnown: true, imagePrice: 0.04, outputs: ["a", "b"], calls: 2,
    operations: [1, 2].map((image) => ({ ...done, tool: "illustration", image })),
  }));
  await act(async () => fireEvent.click(ui.getByRole("button")));
  expect(ui.getByText("Seul le total a été enregistré pour cette demande.")).toBeTruthy();
  expect(ui.container.textContent).not.toContain("$US");
});
