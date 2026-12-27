import { afterEach, expect, spyOn, test } from "bun:test";
import { agent, requestsTo, respond, restoreMocks, routerPlanSchema, routerText, sendArgs, setup, toolCalls } from "./fixtures";
import { defaultOptions } from "./models";
import { providerTimeout } from "../convex/agent/generation";
import { planRequest } from "../convex/agent/planner";

afterEach(restoreMocks);
const text = "J’aimerais que tu continues l’histoire avec 2 nouvelles pages, avec des rebondissements, des plans dynamiques et des effets.";
const bounds = { x: 20, y: 20, width: 960, height: 1360 };
const page = pageId => ({ tool: "createPage", pageId, name: "Suite " + pageId, width: 1000, height: 1400 });
const image = (pageId, id) => ({ tool: "generateImage", pageId, id, prompt: "Le quai sous la pluie", bounds });
const first = { message: "Arrivée au port", commands: [page("p2"), image("p2", "quai")], nextStep: "continue" };
const second = { message: "Une silhouette surgit", commands: [page("p3"), image("p3", "ombre")], nextStep: "lettering" };
const finish = {
  message: "Deux pages pour révéler le passager.",
  commands: [{ tool: "addEffect", pageId: "p3", id: "impact", panelId: "ombre", effect: { pattern: "burst" } }],
};
const inspect = toolCalls(["inspectPage", { pageId: "p1", offset: 0 }]);

async function run(...replies) {
  const { alice, state, queued } = await setup();
  const calls = respond(...replies);
  await alice.mutation(agent.turns.send, { ...sendArgs, text });
  await queued.shift()();
  const [turn] = (await state()).turns;
  expect(await requestsTo("/images/jobs")).toHaveLength(0);
  expect(turn.outputs).toEqual([]);
  return { calls, turn };
}

test("l’agent choisit la suite page par page, puis ajoute un effet sur la seconde", async () => {
  const { calls, turn } = await run(first, second, finish);
  expect(turn).toMatchObject({ status: "approval", calls: 3, costKnown: true, tokens: 450 });
  expect(turn.spent).toBeCloseTo(.06);
  expect(turn.operations.map(op => op.tool)).toEqual(["planArtwork", "planBatch", "planLettering", "proposeChanges"]);
  expect(JSON.parse(turn.plan)).toEqual({
    message: finish.message, commands: [...first.commands, ...second.commands, ...finish.commands],
  });
  expect(routerPlanSchema(calls[0]).properties.nextStep).toBeDefined();
  const data = i => JSON.parse(routerText(calls[i].messages.at(-1)).split("\n").at(-1));
  expect(data(1).structure).toEqual({ commands: first.commands, message: first.message });
  expect(data(2).structure.commands).toEqual([...first.commands, ...second.commands]);
  expect(data(2).cadres.map(frame => frame.id)).toEqual(["quai", "ombre"]);
  expect(routerText(calls[2].messages.at(-1))).toContain(text);
  expect(JSON.stringify(turn.operations)).not.toContain("Le quai");
});

test("après une consultation et deux pages, le modèle peut demander un quatrième appel de lettrage", async () => {
  const { calls, turn } = await run(inspect, first, second, finish);
  expect(turn).toMatchObject({ status: "approval", calls: 4, tokens: 600, costKnown: true });
  expect(turn.spent).toBeCloseTo(.10);
  expect(calls).toHaveLength(4);
  expect(routerText(calls[1].messages[0])).not.toContain("Dernier appel");
  expect(calls[2].tools).toBeUndefined();
  expect(turn.operations[0]).toMatchObject({ tool: "inspectPage", status: "done" });
  expect(turn.operations[1].cost.amount).toBeCloseTo(.02);
  expect(JSON.parse(turn.plan).commands).toEqual([...first.commands, ...second.commands, ...finish.commands]);
});

test("huit lectures distinctes peuvent précéder plusieurs étapes sans plafond de tours du SDK", async () => {
  const reads = Array.from({ length: 8 }, (_, index) =>
    toolCalls(["inspectPage", { pageId: "p1", offset: 12 * index }]));
  const { calls, turn } = await run(...reads, first, second, finish);
  expect(turn).toMatchObject({ status: "approval", calls: 11, tokens: 1650, planningUsage: { calls: 11 } });
  expect(turn.spent).toBeCloseTo(.66);
  expect(turn.operations.filter(op => op.tool === "inspectPage")).toHaveLength(8);
  expect(calls[7].tool_choice).not.toBe("none");
  expect(calls[8].tool_choice).toBe("none");
  expect(JSON.parse(turn.plan).commands).toHaveLength(5);
});

test("le modèle choisit quand terminer une longue composition et peut conclure sans nouveaux calques", async () => {
  const effects = Array.from({ length: 8 }, (_, i) => ({
    message: "Finitions", nextStep: "lettering", commands: [{ ...finish.commands[0], id: "effet" + i }],
  }));
  const summary = { message: "Les deux planches sont prêtes.", commands: [], nextStep: "finish" };
  const { calls, turn } = await run(first, second, ...effects, summary);
  expect(calls).toHaveLength(11);
  expect(turn.status).toBe("approval");
  expect(JSON.parse(turn.plan)).toEqual({
    message: summary.message, commands: [...first.commands, ...second.commands, ...effects.flatMap(e => e.commands)],
  });
});

test("une consultation déjà faite ferme les outils et permet une réponse", async () => {
  const { calls, turn } = await run(inspect, inspect, { message: "La page est vide.", commands: [] });
  expect(calls[2].tool_choice).toBe("none");
  expect(turn.operations.filter(op => op.tool === "inspectPage")).toHaveLength(1);
  expect(turn.status).toBe("answered");
});

test("un fournisseur ignorant la fermeture des outils ne peut pas boucler", async () => {
  const { calls, turn } = await run(inspect, inspect, inspect, inspect);
  expect(calls).toHaveLength(3);
  expect(turn).toMatchObject({ status: "failed", calls: 3 });
  expect(turn.plan).toBeUndefined();
});

test("une étape vide qui demande de continuer ne provoque aucun appel supplémentaire", async () => {
  const { calls, turn } = await run(first, { message: "Encore", commands: [], nextStep: "continue" });
  expect(calls).toHaveLength(2);
  expect(turn.error).toContain("boucle");
  expect(turn.plan).toBeUndefined();
});

test("une boucle de modifications déjà validées est interrompue même si le message change", async () => {
  const margin = n => ({ message: "Marge", commands: [{ tool: "updatePage", pageId: "p1", patch: { margin: n } }],
    nextStep: "continue" });
  const { calls, turn } = await run(margin(10), margin(20), margin(30), { ...margin(10), message: "Autre texte" });
  expect(calls).toHaveLength(4);
  expect(turn.status).toBe("failed");
  expect(turn.error).toContain("boucle");
  expect(turn.plan).toBeUndefined();
});

test("le délai global interrompt la préparation entre deux étapes, même si les commandes progressent", async () => {
  const calls = respond(first, second, finish);
  const started = Date.now();
  const clock = spyOn(Date, "now").mockReturnValue(started);
  const turn = { _id: "test", settings: defaultOptions, text, costKnown: true, spent: 0 };
  await expect(planRequest("test", turn, "{}", JSON.parse(sendArgs.context), [], async update => {
    if (update.tokens >= 300) clock.mockReturnValue(started + providerTimeout + 1);
    return true;
  })).rejects.toThrow("Délai");
  expect(calls).toHaveLength(2);
});

test("l’annulation avant le quatrième appel empêche sa facturation", async () => {
  const calls = respond(inspect, first, second, finish);
  const turn = { _id: "test", settings: defaultOptions, text, costKnown: true, spent: 0 };
  await expect(planRequest("test", turn, "{}", JSON.parse(sendArgs.context), [], async u => u.calls < 4))
    .rejects.toThrow();
  expect(calls).toHaveLength(3);
});

test("une étape inconnue ne déclenche aucun outil, dessin ou appel supplémentaire", async () => {
  const { calls, turn } = await run({ ...first, nextStep: "approve" });
  expect(calls).toHaveLength(1);
  expect(turn.status).toBe("failed");
  expect(turn.plan).toBeUndefined();
});

test("les contraintes portent sur l’ensemble de la proposition, même en plusieurs étapes", async () => {
  const extra = { message: "Trois autres pages", commands: [page("p4"), page("p5"), page("p6")] };
  const { calls, turn } = await run(inspect, { ...first, commands: [page("p2"), page("p3")] }, extra, extra);
  expect(calls).toHaveLength(4);
  expect(turn.status).toBe("failed");
  expect(turn.plan).toBeUndefined();
});

test("une révision garde le titre et la mémoire de la première étape, hors des commandes", async () => {
  const meta = { conversationTitle: "Le quai", memory: [{ page: 1, summary: "Départ du bateau." }] };
  const turn = { _id: "test", revisionOf: "prior", settings: defaultOptions, text, costKnown: true, spent: 0 };
  const calls = respond({ ...first, ...meta }, { ...second, nextStep: null });
  const result = await planRequest("test", turn, "{}", JSON.parse(sendArgs.context), [], async () => true, true);
  expect(calls).toHaveLength(2);
  expect(result).toEqual({ ...meta, commands: [...first.commands, ...second.commands], message: second.message });
  expect(routerText(calls[1].messages.at(-1))).not.toContain(meta.memory[0].summary);
});
