import { expect, test } from "bun:test";
import { act, fireEvent, render } from "@testing-library/react/pure";
import { createElement as h } from "react";
import { defaultOptions } from "@my-better-t-app/backend/agent/models";
import { illustrationTargets } from "@/lib/comic/agent/activity";
import { organizeStoryboard } from "@/lib/comic/agent/storyboard";
import { setupProjectDom } from "../projects/project-tabs-test-utils";
import { DrawingActivity } from "./drawing-activity";
import { PlanningActivity } from "./planning-activity";

setupProjectDom();

const startedAt = Date.now() - 8000;
const planningUsage = { startedAt, calls: 1, tokens: 320, cost: "included" };
const turn = {
  status: "planning", settings: defaultOptions, outputs: [], planningUsage,
  trace: { cards: [{ name: "Susanne", kind: "character" }], memoryPages: 4 },
};
const draft = { kind: "artwork", detail: "2 pages · 5 scènes" };
const view = data => h(PlanningActivity, { turn: { ...turn, ...data } });

test("l’activité distingue le contexte, les consultations et le départ retenu pour la suite", async () => {
  const trace = { cards: [], memoryPages: 6,
    chapter: { activePage: 1, pageCount: 6, lastStoryPage: 6, chapterNumber: 1, previewPages: [1, 5, 6] } };
  const ui = render(view({ trace }));
  expect(ui.getByText("Chapitre 1 · 6 pages")).toBeTruthy();
  expect(ui.getByText("Page active 1 · Fin du récit p. 6")).toBeTruthy();
  expect(ui.getByText("Aperçus joints · p. 1, 5, 6")).toBeTruthy();
  expect(ui.queryByText("Lecture du chapitre")).toBeNull();
  expect(ui.queryByText(/Suite après/)).toBeNull();
  const op = { tool: "readChapter", status: "running", startedAt, toolCall: true };
  ui.rerender(view({ trace, operations: [op] }));
  expect(ui.queryByText(/Suite après/)).toBeNull();
  const operations = [{ ...op, status: "done", continueFrom: 6, detail: "Détail p. 5 et 6" }];
  ui.rerender(view({ trace, operations }));
  expect(ui.getByText("Suite après la page 6")).toBeTruthy();
  await act(async () => fireEvent.click(ui.getByRole("button", { name: /Lecture du chapitre/ })));
  expect(ui.getByText("readChapter")).toBeTruthy();
  ui.rerender(view({ trace, operations, status: "approval" }));
  expect(ui.getByRole("button", { name: /Suite après la page 6/, expanded: false })).toBeTruthy();
});

test("dès le premier appel, le journal affiche le contexte puis le brouillon et replie les coûts", async () => {
  const ui = render(view({}));
  expect(ui.getByRole("status").textContent).toBe("En attente du modèle…");
  expect(ui.getByText("Fiche jointe · Susanne")).toBeTruthy();
  expect(ui.getByText("4 pages fournies en contexte")).toBeTruthy();
  expect(ui.getByText(/^\d+ s$/)).toBeTruthy();
  expect(ui.queryByText("320 tokens")).toBeNull();
  const next = { planningUsage: { ...planningUsage, draft } };
  ui.rerender(view(next));
  expect(ui.getByRole("status").textContent).toContain("Écriture des scènes");
  expect(ui.getByText("Brouillon de l’étape").parentElement.textContent).toContain("2 pages · 5 scènes");
  await act(async () => fireEvent.click(ui.getByRole("button", { name: "Détails techniques" })));
  expect(ui.getByText("320 tokens")).toBeTruthy();
  ui.rerender(view({ ...next, status: "failed" }));
  expect(ui.getByText("Brouillon non validé")).toBeTruthy();
  expect(ui.getByText("Préparation interrompue")).toBeTruthy();
  expect(ui.queryByText(/étape sauvegardée/)).toBeNull();
});

test("un outil montre son résultat et son nom technique à la demande, les choix restent consultables après validation", async () => {
  const tool = { tool: "inspectPage", toolCall: true, status: "done", startedAt, target: "Le quai", detail: "8 calques", durationMs: 12 };
  const creativeNote = "Je resserre le cadrage autour de Susanne.";
  const operations = [tool, { tool: "planArtwork", status: "done", startedAt, creativeNote }];
  const ui = render(view({ planningUsage: { ...planningUsage, preparingTool: "inspectPage" } }));
  expect(ui.getByRole("status").textContent).toBe("Préparation d’un outil…");
  expect(ui.getByText("inspectPage")).toBeTruthy();
  ui.rerender(view({ operations, savedStages: 1 }));
  expect(ui.getByText(/8 calques/)).toBeTruthy();
  expect(ui.queryByText("inspectPage")).toBeNull();
  await act(async () => fireEvent.click(ui.getByRole("button", { name: /Lecture de la planche/ })));
  expect(ui.getByText("inspectPage")).toBeTruthy();
  expect(ui.getByText("1 étape sauvegardée")).toBeTruthy();
  ui.rerender(view({ operations, status: "approval" }));
  const summary = ui.getByRole("button", { name: "2 étapes effectuées" });
  expect(summary.getAttribute("aria-expanded")).toBe("false");
  await act(async () => fireEvent.click(summary));
  expect(ui.getByText(creativeNote)).toBeTruthy();
});

test("la carte suit le vrai ordre de génération, y compris si la seconde case est dessinée en premier", () => {
  const sheets = organizeStoryboard([
    { tool: "createPage", name: "Le port", pageId: "p", width: 900, height: 1200 },
    { tool: "createLayout", pageId: "p", layout: "split", frames: [{ id: "a" }, { id: "b" }] },
    { tool: "generateImage", pageId: "p", id: "b", prompt: "Texte privé", scene: "La silhouette s’approche." },
    { tool: "generateImage", pageId: "p", id: "a", prompt: "Détails privés" },
  ], []);
  const activity = (outputs, status) => h(DrawingActivity, {
    sheets, targets: illustrationTargets(sheets), turn: { status, outputs, operations: [] },
  });
  const ui = render(activity([], "drawing"));
  expect(ui.getByText("Le port · Case 2")).toBeTruthy();
  expect(ui.getByText(/La silhouette/)).toBeTruthy();
  expect(ui.getByRole("status").textContent).toContain("Illustration 1 sur 2");
  expect(ui.container.textContent).not.toContain("privé");
  ui.rerender(activity(["a"], "failed"));
  expect(ui.getByRole("status").textContent).toContain("Illustration 2 sur 2 · interrompue");
  expect(ui.getByText("Le port · Case 1")).toBeTruthy();
  expect(ui.container.textContent).not.toMatch(/privé|silhouette/);
});
