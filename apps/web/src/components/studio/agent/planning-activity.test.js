import { afterEach, beforeEach, expect, test } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { defaultOptions } from "@my-better-t-app/backend/agent/models";
import { illustrationTargets } from "@/lib/comic/agent/activity";
import { organizeStoryboard } from "@/lib/comic/agent/storyboard";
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

test("la trace distingue la correction en cours, la réussite et l’échec sans compter deux fois le même problème", async () => {
  const check = { ...done, tool: "proposeChanges", status: "review", detail: "Case introuvable" };
  const repair = { ...step, tool: "repairPlan", repair: "model" };
  const ui = render(view({ status: "planning", operations: [check, repair] }));
  expect(ui.getByRole("status").textContent).toBe("Correction automatique en cours…");
  expect(ui.getByText("Correction par l’agent…")).toBeTruthy();
  const operations = [{ ...check, status: "corrected" }, { ...repair, status: "done", cost: { amount: .02, known: true } }];
  ui.rerender(view({ status: "approval", operations }));
  const header = ui.getByRole("button");
  expect(header.textContent).toBe("2 étapes effectuées · 1 correction automatique");
  await act(async () => fireEvent.click(header));
  expect(ui.container.textContent).toContain("correction validée");
  expect(ui.container.textContent).toContain("Case introuvable");
  expect(ui.getByText("Correction par l’agent").closest('[data-slot="trace-line"]').textContent).toMatch(/0,02\s\$US/);
  ui.rerender(view({ status: "approval", operations: [operations[0], { ...repair, status: "done", repair: "local" }] }));
  expect(ui.getByText("Correction automatique locale")).toBeTruthy();
  expect(ui.container.textContent).not.toContain("$US");
  ui.rerender(view({ status: "failed", operations: [check, { ...repair, status: "review" }] }));
  expect(header.textContent).toBe("Échec de la correction automatique");
  expect(ui.container.textContent).not.toContain("correction validée");
});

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

test("les contrôles corrigés restent visibles sans alerte et le Directeur suit ses illustrations", async () => {
  const operations = [
    { ...done, tool: "planLettering", status: "review" },
    { ...done, tool: "repairPlan" },
    { ...done, tool: "illustration", image: 1 },
    { ...step, tool: "directComposition" },
  ];
  const targets = illustrationTargets(organizeStoryboard([
    { tool: "createPage", pageId: "p", name: "Le quai", width: 900, height: 900 },
    { tool: "createLayout", pageId: "p", layout: "split", frames: [{ id: "a" }, { id: "b" }] },
    { tool: "generateImage", pageId: "p", id: "b" },
  ], []));
  const turn = { status: "ready", operations, outputs: ["file"] };
  const ui = render(createElement(PlanningActivity, { turn, targets }));
  expect(ui.getByRole("status").textContent).toContain("Analyse des illustrations");
  expect(ui.container.textContent).not.toContain("étapes effectuées");
  expect(ui.getByText("Le quai · Case 2")).toBeTruthy();
  expect(ui.container.textContent).toContain("Effets et lettrage · correction validée");
  expect(ui.container.textContent).not.toContain("à revoir");
  ui.rerender(view({ ...turn, operations: [...operations.slice(0, -1), { ...done, tool: "directComposition" }] }));
  await act(async () => fireEvent.click(ui.getByRole("button", { name: "4 étapes effectuées" })));
  const list = ui.container.querySelector('[data-slot="trace-collapsible-content-inner"]').textContent;
  expect(list.indexOf("Illustration 1")).toBeLessThan(list.indexOf("Analyse des illustrations"));
});

test("les alertes locales sont celles de la version affichée", () => {
  const preview = (warnings) => ({
    pages: [{ id: "p", name: "La gare" }],
    checks: new Map([["p", { checked: 2, adjusted: ["Bulle A"], warnings }]]),
  });
  const turn = { status: "ready" };
  const ui = render(createElement(PlanningActivity, { turn, preview: preview(["Texte rogné"]) }));
  expect(ui.getByRole("button").textContent).toContain("1 à revoir");
  ui.rerender(createElement(PlanningActivity, { turn, preview: preview([]) }));
  expect(ui.getByRole("button").textContent).not.toContain("à revoir");
});

test("les tentatives sont chargées à la demande sans attribuer le coût cumulé au dernier essai", async () => {
  const queries = [];
  const previous = {
    number: 1, model: defaultOptions.imageModel, error: "Fichier illisible",
    operations: [{ ...done, tool: "illustration", image: 1, status: "interrupted", cost: { amount: .01, known: true } }],
  };
  const client = {
    watchQuery(query, args) {
      queries.push([getFunctionName(query), args.id, args.image]);
      return {
        onUpdate: () => () => {},
        localQueryResult: () => ({ page: [previous], isDone: true, continueCursor: "" }),
      };
    },
  };
  const turn = {
    _id: "turn", status: "ready", retries: [0, 1], outputs: ["file"], calls: 1,
    operations: [{ ...done, tool: "illustration", image: 1, cost: { amount: .04, known: true } }],
    costs: { chat: "included", images: [{ amount: .05, known: true }] },
  };
  const ui = render(createElement(ConvexProvider, { client }, view(turn)));
  await act(async () => fireEvent.click(ui.getByRole("button", { name: /1 reprise/ })));
  expect(queries).toHaveLength(0);
  expect(ui.container.textContent).toContain("0,04");
  expect(ui.container.textContent).not.toContain("0,05");
  await act(async () => fireEvent.click(ui.getByRole("button", { name: /1 tentative précédente/ })));
  expect(queries[0]).toEqual(["agent/studio:attempts", "turn", 1]);
  expect(ui.getByText("Fichier illisible")).toBeTruthy();
  expect(ui.container.textContent).toContain("0,01");
  expect(ui.getByText("Total de l’illustration, dernier essai compris").parentElement.textContent).toContain("0,05");
});
