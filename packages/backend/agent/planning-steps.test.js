import { afterEach, expect, spyOn, test } from "bun:test";
import { agent, requestsTo, respond, restoreMocks, routerPlanSchema, routerText, sendArgs, setup, toolCalls } from "./fixtures";
import { defaultOptions } from "./models";
import { providerTimeout } from "../convex/agent/generation";
import { planRequest } from "../convex/agent/planner";
import { internal } from "../convex/_generated/api";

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
  while (queued.length) await queued.shift()();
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

test("l’agent explore douze pages distinctes puis décide de passer à la composition", async () => {
  const { alice, state, queued } = await setup();
  const context = JSON.parse(sendArgs.context);
  const pages = Array.from({ length: 12 }, (_, i) =>
    ({ ...context.pages[0], id: i ? "source" + i : "p1", name: "Page " + (i + 1) }));
  const calls = respond(...pages.map(({ id }) => toolCalls(["inspectPage", { pageId: id, offset: 0 }])),
    first, second, finish);
  await alice.mutation(agent.turns.send, { ...sendArgs, text, context: JSON.stringify({ ...context, pages }) });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn).toMatchObject({ status: "approval", calls: 15, tokens: 2250, planningUsage: { calls: 15 } });
  expect(turn.spent).toBeCloseTo(1.20);
  expect(turn.operations.filter(op => op.tool === "inspectPage")).toHaveLength(12);
  expect(calls[12].tools.map(t => t.function.name)).toContain("inspectPage");
  expect(calls[12].tool_choice).not.toBe("none");
  expect(calls[12].messages.filter(m => m.role === "tool")).toHaveLength(12);
  expect(JSON.parse(turn.plan).commands).toHaveLength(5);
});

test("changer le décalage sur une page vide finit par fermer les outils, puis permet de conclure", async () => {
  const reads = Array.from({ length: 4 }, (_, i) => toolCalls(["inspectPage", { pageId: "p1", offset: 12 * i }]));
  const { calls, turn } = await run(...reads, { message: "Page vide", commands: [] });
  expect(calls[3].tool_choice).not.toBe("none");
  expect(calls[4].tool_choice).toBe("none");
  expect(routerText(calls[4].messages[0])).toContain("Les consultations sont terminées");
  expect(turn.status).toBe("answered");
});

test("un seul résultat nouveau dans un groupe d’appels parallèles relance la progression", async () => {
  const read = offset => ["inspectPage", { pageId: "p1", offset }];
  const { calls, turn } = await run(inspect, toolCalls(read(12)), toolCalls(read(24)),
    toolCalls(read(36), ["getStudioPresets", { category: "pages" }]), toolCalls(read(48)), toolCalls(read(60)),
    toolCalls(read(0), ["inspectSelection", { offset: 0 }]), { message: "Aucune sélection", commands: [] });
  expect(calls.every(c => c.tool_choice !== "none")).toBe(true);
  expect(turn.operations.filter(op => op.tool === "inspectPage")).toHaveLength(6);
  expect(turn.status).toBe("answered");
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

test("les trois étapes dépassent ensemble cinq minutes et chaque appel garde son propre délai", async () => {
  const { alice, state, queued, timeouts } = await setup();
  const calls = respond(first, second, finish);
  const started = Date.now();
  const clock = spyOn(Date, "now").mockReturnValue(started);
  await alice.mutation(agent.turns.send, { ...sendArgs, text });
  for (let index = 1; index <= 3; index++) {
    const expire = timeouts.at(-1);
    await queued.shift()();
    expect(calls).toHaveLength(index);
    clock.mockReturnValue(started + index * (providerTimeout - 5_000));
    await expire();
    const [turn] = (await state()).turns;
    if (index < 3) {
      expect(turn).toMatchObject({ status: "planning", savedStages: index });
      expect(turn.plan).toBeUndefined();
      expect(JSON.stringify(turn)).not.toContain("Le quai sous la pluie");
    } else {
      expect(turn).toMatchObject({ status: "approval", calls: 3, planningUsage: { calls: 3, tokens: 450 } });
      expect(turn.savedStages).toBeUndefined();
    }
  }
  expect(setTimeout.mock.calls.filter(([, ms]) => ms === providerTimeout)).toHaveLength(3);
  expect(queued).toHaveLength(0);
});

test("une expiration après deux pages reprend au lettrage une seule fois et ignore les anciens tickets", async () => {
  const { t, alice, bob, queued, state, timeouts } = await setup();
  const calls = respond(inspect, first, second, finish);
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, text });
  while (calls.length < 3 && queued.length) await queued.shift()();
  expect(await t.run(ctx => ctx.db.get(id))).toMatchObject({ step: 3, running: false, status: "planning" });
  const ticket = { id, step: 3 };
  const job = await t.mutation(internal.agent.steps.take, ticket);
  expect(job.turn.checkpoint).toMatchObject({ nextStep: "lettering", stages: 2 });
  await timeouts.at(-1)();
  const [failed] = (await state()).turns;
  expect(failed).toMatchObject({ status: "failed", savedStages: 2, resumeStep: "lettering" });
  expect(failed.plan).toBeUndefined();
  expect(failed.retryPages).toBeUndefined();
  expect(calls).toHaveLength(3);
  await expect(bob.mutation(agent.turns.resume, { id })).rejects.toThrow();
  await expect(alice.mutation(agent.turns.approve, { id, changes: [] })).rejects.toThrow();
  await alice.mutation(agent.turns.resume, { id });
  await expect(alice.mutation(agent.turns.resume, { id })).rejects.toThrow();
  expect(await t.mutation(internal.agent.steps.advance, {
    ...ticket, operations: [], next: { pendingInput: "obsolete" },
  })).toBe(false);
  await t.mutation(internal.agent.steps.fail, { ...ticket, error: "Ancienne expiration" });
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(4);
  const data = JSON.parse(routerText(calls[3].messages.at(-1)).split("\n").at(-1));
  expect(data.structure.commands).toEqual([...first.commands, ...second.commands]);
  const [ready] = (await state()).turns;
  expect(ready).toMatchObject({ status: "approval", calls: 4, tokens: 600, planningUsage: { calls: 1, tokens: 150 } });
  expect(ready.spent).toBeCloseTo(.10);
  expect(ready.operations.map(o => o.tool)).toEqual(["inspectPage", "planArtwork", "planBatch", "planLettering", "proposeChanges"]);
  expect(JSON.parse(ready.plan).commands).toEqual([...first.commands, ...second.commands, ...finish.commands]);
  expect((await t.run(ctx => ctx.db.get(id))).checkpoint).toBeUndefined();
  expect(await requestsTo("/images/jobs")).toHaveLength(0);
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
  const args = ["{}", JSON.parse(sendArgs.context), [], async () => true, true];
  const saved = await planRequest("test", turn, ...args);
  const checkpoint = { nextStep: saved.nextStep, plan: JSON.stringify(saved.plan), title: saved.title, notes: saved.notes };
  const result = await planRequest("test", { ...turn, checkpoint, operations: saved.operations }, ...args);
  expect(calls).toHaveLength(2);
  expect(result).toMatchObject({ title: meta.conversationTitle, notes: meta.memory, nextStep: "finish" });
  expect(result.plan).toEqual({ commands: [...first.commands, ...second.commands], message: second.message });
  expect(routerText(calls[1].messages.at(-1))).not.toContain(meta.memory[0].summary);
});
