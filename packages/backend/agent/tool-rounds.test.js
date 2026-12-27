import { afterEach, expect, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { agent, respond, restoreMocks, routerText, sendArgs, setup, toolCalls } from "./fixtures";

afterEach(restoreMocks);
const answer = { message: "Lecture terminée.", commands: [] };

test("les neuf consultations d’un seul tour ne masquent aucun résultat et la pause bloque l’appel suivant", async () => {
  const { alice, state, queued, t } = await setup();
  const context = JSON.parse(sendArgs.context);
  const pages = Array.from({ length: 9 }, (_, i) =>
    ({ ...context.pages[0], id: "p" + (i + 1), name: "Page " + (i + 1) }));
  const round = toolCalls(...pages.map(({ id }) => ["inspectPage", { pageId: id, offset: 0 }]));
  round.tool_calls.forEach((call, i) => { call.id = "private-call-" + i; });
  const calls = respond(round, answer);
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, context: JSON.stringify({ ...context, pages }) });
  await queued.shift()();
  const [live] = (await state()).turns;
  expect(live.operations.map(op => op.target)).toEqual(pages.map(page => page.name));
  expect(live.operations.every(op => op.status === "done")).toBe(true);
  expect(JSON.stringify(live)).not.toContain("private-call");
  await alice.mutation(agent.steps.pause, { id });
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(1);
  expect((await state()).turns[0]).toMatchObject({ calls: 1, pauseRequested: true });
  expect((await t.run(ctx => ctx.db.get(id))).pendingInput).toBeUndefined();
});

test("l’ordre des clés ne permet pas de relancer une consultation identique", async () => {
  const { alice, queued, state } = await setup();
  const calls = respond(toolCalls(["inspectPage", { pageId: "p1", offset: 0 }]),
    toolCalls(["inspectPage", { offset: 0, pageId: "p1" }]), answer);
  await alice.mutation(agent.turns.send, sendArgs);
  while (queued.length) await queued.shift()();
  expect(calls[2].tool_choice).toBe("none");
  expect((await state()).turns[0].operations).toHaveLength(1);
});

test("les mesures de répliques différentes restent utiles même si toutes débordent", async () => {
  const { alice, state, queued } = await setup();
  const measurements = ["Port", "Quai", "Mer", "Cap", "Île"].map(text =>
    toolCalls(["measureText", { text, fontSize: 64, width: 220, height: 20 }]));
  const calls = respond(...measurements, answer);
  await alice.mutation(agent.turns.send, sendArgs);
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(calls.every(call => call.tool_choice !== "none")).toBe(true);
  expect(turn.operations.filter(op => op.status === "review")).toHaveLength(5);
  expect(turn.status).toBe("answered");
});

test("les longs résultats sont transmis intégralement entre appels sans apparaître dans le journal", async () => {
  const { alice, t, queued, state } = await setup();
  const summary = "Une révélation confidentielle. ".repeat(1700);
  const chapter = JSON.stringify({ summary, threads: [{ id: "fil", name: "Piste", color: "mint" }], beats: [], links: [] });
  const calls = respond(toolCalls(["readStoryNodes", { scope: "chapter", ids: [] }]),
    toolCalls(["inspectPage", { pageId: "p1", offset: 0 }]), answer);
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, workspace: { chapter } });
  await queued.shift()();
  const pending = (await t.run(ctx => ctx.db.get(id))).pendingInput;
  expect(pending.length).toBeLessThan(summary.length);
  expect(pending).not.toContain("confidentielle");
  while (queued.length) await queued.shift()();
  const message = calls[2].messages.find(m => m.tool_call_id === "call_readStoryNodes");
  expect(JSON.parse(routerText(message)).summary).toBe(summary);
  const [turn] = (await state()).turns;
  expect(turn.status).toBe("answered");
  expect(JSON.stringify(turn)).not.toContain("confidentielle");
  expect((await t.run(ctx => ctx.db.get(id))).pendingInput).toBeUndefined();
});

test("un contexte trop volumineux interrompt la tâche avant de lancer un nouvel appel", async () => {
  const { alice, t, queued, state } = await setup();
  const calls = respond(answer);
  const id = await alice.mutation(agent.turns.send, sendArgs);
  const ticket = { id, step: 0 };
  await t.mutation(internal.agent.steps.take, ticket);
  expect(await t.mutation(internal.agent.steps.advance, {
    ...ticket, operations: [], next: { pendingInput: "a".repeat(1024 * 1024) },
  })).toBe(false);
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(0);
  expect((await state()).turns[0]).toMatchObject({ status: "failed", error: expect.stringContaining("volumineux") });
});
