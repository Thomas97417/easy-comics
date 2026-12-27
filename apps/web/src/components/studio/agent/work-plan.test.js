import { expect, test } from "bun:test";
import { workPlan } from "./work-plan";

const turn = {
  status: "planning", text: "Crée un manga en quatre cases avec des bulles et des effets",
  outputs: [], settings: { director: true },
};
const commands = [
  { tool: "createLayout", pageId: "p", frames: [{ id: "a" }, { id: "b" }] },
  ...["a", "b"].map(id => ({ tool: "generateImage", pageId: "p", id })),
  { tool: "addBubble", pageId: "p", id: "reply" },
];
const plan = { commands };
const staged = { ...turn, operations: [{ tool: "planArtwork", status: "done" }, { tool: "planLettering", status: "running" }] };
const drawing = { ...staged, status: "drawing", outputs: ["file-a"] };
const ready = { ...drawing, status: "ready", outputs: ["file-a", "file-b"] };
const current = { checks: new Map() };
const states = steps => steps.map(step => step.state);

test("le plan suit les étapes choisies par le modèle, sans prédiction d’après le message", () => {
  expect(workPlan(turn)).toEqual([]);
  expect(states(workPlan(staged))).toEqual(["done", "running"]);
  const retry = [staged.operations[0], { tool: "planLettering", status: "review" }, { tool: "repairPlan", status: "running" }];
  expect(workPlan({ ...staged, operations: retry })[1]).toMatchObject({ state: "running", detail: "Correction" });
  expect(states(workPlan({ ...staged, status: "failed" }))).toEqual(["done", "error"]);
  const operations = [{ tool: "planBatch", status: "done" }, { tool: "planBatch", status: "running" }];
  const batches = workPlan({ ...turn, text: "Et après ?", operations });
  expect(states(batches)).toEqual(["done", "running"]);
  expect(batches[1].label).toBe("Poursuivre la composition");
  expect(states(workPlan({ ...staged, status: "approval" }, plan)))
    .toEqual(["done", "done", "waiting", "next", "next", "next", "next"]);
});

test("l’approbation recalcule les images, une reprise conserve le nombre déjà produit", () => {
  const review = { plan: { commands: commands.slice(0, 2) }, excluded: ["2", "3"], count: 3 };
  const proposal = { review, director: {} };
  const approval = { ...staged, status: "approval" };
  expect(workPlan(approval, plan, proposal)[3]).toMatchObject({ state: "next", detail: "0/1" });
  review.plan.commands.pop();
  expect(workPlan(approval, plan, proposal).some(step => step.label.includes("Illustrer"))).toBe(false);
  expect(workPlan(drawing, plan)[3]).toMatchObject({ state: "running", detail: "1/2" });
  expect(workPlan({ ...drawing, status: "failed" }, plan)[3]).toMatchObject({ state: "error", detail: "1/2" });
  expect(workPlan({ ...drawing, retries: [0, 0, 1] }, plan)[3]).toMatchObject({ state: "running", detail: "1/2" });
  expect(states(workPlan({ ...drawing, status: "dismissed" }, plan))).toEqual(["done", "done", "done", "stopped"]);
});

test("l’aperçu, le Directeur et la décision finale ont des états indépendants", () => {
  expect(states(workPlan(ready, plan)).slice(-3)).toEqual(["running", "next", "next"]);
  const direction = { stage: "comparing" };
  const proposal = { director: { current, pending: true } };
  expect(states(workPlan({ ...ready, direction }, plan, proposal)).slice(-3)).toEqual(["done", "running", "next"]);
  direction.stage = "complete";
  proposal.director.pending = false;
  expect(states(workPlan({ ...ready, direction }, plan, proposal)).slice(-3)).toEqual(["done", "done", "waiting"]);
  expect(workPlan({ ...ready, direction, status: "applied", excluded: ["3"] }, plan).at(-1))
    .toMatchObject({ state: "done", detail: "En partie" });
});

test("les questions et petites corrections n’encombrent pas le fil", () => {
  const simple = { ...turn, text: "Déplace la bulle" };
  expect(workPlan(simple)).toEqual([]);
  expect(workPlan({ ...simple, status: "ready" }, { commands: [{ tool: "updateLayer" }] })).toEqual([]);
  expect(workPlan({ ...staged, status: "answered" }, { commands: [] })).toEqual([]);
  expect(workPlan({ ...turn, text: "Dessine une planche de 4 cases" })).toEqual([]);
});
