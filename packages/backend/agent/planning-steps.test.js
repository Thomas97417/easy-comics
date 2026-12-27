import { afterEach, expect, test } from "bun:test";
import { agent, requestsTo, respond, restoreMocks, routerPlanSchema, routerText, sendArgs, setup } from "./fixtures";
import { defaultOptions, maxPlanningCalls } from "./models";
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
const inspect = {
  role: "assistant", tool_calls: [{ index: 0, id: "read", type: "function",
    function: { name: "inspectPage", arguments: '{"pageId":"p1","offset":0}' } }],
};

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

test("l’agent peut utiliser un outil puis terminer en deux étapes avec le même budget", async () => {
  const { calls, turn } = await run(inspect, first, { ...second, nextStep: "finish" });
  expect(turn.status).toBe("approval");
  expect(calls).toHaveLength(maxPlanningCalls);
  expect(routerText(calls[1].messages[0])).toContain("Il reste 1 appel");
  expect(routerText(calls[1].messages[0])).not.toContain("Il reste 2 appels");
  expect(calls[2].tools).toBeUndefined();
  expect(turn.operations[0]).toMatchObject({ tool: "inspectPage", status: "done" });
  expect(turn.operations[1].cost.amount).toBeCloseTo(.02);
  expect(JSON.parse(turn.plan).commands).toEqual([...first.commands, ...second.commands]);
});

test("une suite obligatoire hors budget ne publie jamais un découpage partiel", async () => {
  const { calls, turn } = await run(inspect, first, second);
  expect(calls).toHaveLength(maxPlanningCalls);
  expect(turn.status).toBe("failed");
  expect(turn.error).toContain("limite de préparation");
  expect(turn.plan).toBeUndefined();
});

test("une étape inconnue ne déclenche aucun outil, dessin ou appel supplémentaire", async () => {
  const { calls, turn } = await run({ ...first, nextStep: "approve" });
  expect(calls).toHaveLength(1);
  expect(turn.status).toBe("failed");
  expect(turn.plan).toBeUndefined();
});

test("les contraintes portent sur l’ensemble de la proposition, même en plusieurs étapes", async () => {
  const { calls, turn } = await run(inspect, { ...first, commands: [page("p2"), page("p3")] },
    { message: "Trois autres pages", commands: [page("p4"), page("p5"), page("p6")] });
  expect(calls).toHaveLength(maxPlanningCalls);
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
