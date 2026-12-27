import { afterEach, expect, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { trackPlanning } from "../convex/agent/progress";
import { agent, restoreMocks, sendArgs, setup } from "./fixtures";
import { defaultOptions } from "./models";

afterEach(restoreMocks);

async function start() {
  const { t, alice, state } = await setup();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  const ticket = { id, step: 0 };
  const { turn } = await t.mutation(internal.agent.steps.take, ticket);
  const track = trackPlanning(turn, (update) => t.mutation(internal.agent.steps.progress, { ...ticket, ...update }));
  await track.onConfig({ phase: "beforeModel" });
  return { t, alice, ticket, track, read: async () => (await state()).turns[0] };
}

test("deux lectures en parallèle restent dans l’ordre de départ et ne publient que leur progression", async () => {
  const { track, read } = await start();
  const first = { toolName: "inspectPage", toolCallId: "private-a", args: { pageId: "secret" } };
  const second = { ...first, toolCallId: "private-b" };
  await track.onBeforeToolCall({}, first);
  const snapshot = await read();
  expect(snapshot.operations).toEqual([{ tool: "inspectPage", toolCall: true, status: "running", startedAt: expect.any(Number) }]);
  expect(snapshot.activity).toEqual([]);
  await track.onBeforeToolCall({}, second);
  await track.onAfterToolCall({}, { ...second, ok: true, duration: 12, result: { error: "secret" } });
  const partial = await read();
  expect(partial.operations).toEqual([
    snapshot.operations[0],
    { tool: "inspectPage", toolCall: true, startedAt: expect.any(Number), status: "review", durationMs: 12, detail: "Vérification impossible" },
  ]);
  expect(partial.activity).toEqual(["Lecture de la planche · à revoir"]);
  await track.onAfterToolCall({}, { ...first, ok: true, duration: 37, result: { layers: ["secret"] } });
  expect(await read()).toMatchObject({
    calls: 1,
    operations: [{ ...snapshot.operations[0], status: "done", durationMs: 37 }, partial.operations[1]],
  });
  expect(JSON.stringify(await read())).not.toMatch(/secret|private-/);
});

test("l’arrêt ferme les étapes actives et ignore un résultat reçu en retard", async () => {
  const { alice, read, ticket, track } = await start();
  const call = { toolName: "measureText", toolCallId: "a" };
  await track.onBeforeToolCall({}, call);
  await alice.mutation(agent.turns.finish, { id: ticket.id, applied: false });
  const stopped = await read();
  expect(stopped).toMatchObject({
    status: "dismissed", operations: [{ tool: "measureText", status: "interrupted", durationMs: expect.any(Number) }],
  });
  await expect(track.onAfterToolCall({}, { ...call, ok: true, duration: 500 })).rejects.toThrow("interrompue");
  expect(await read()).toEqual(stopped);
});

test("seule une nouvelle vérification réussie sur les mêmes cibles résout une alerte", async () => {
  const { track, read } = await start();
  async function check(ids, outside) {
    const call = { toolName: "validateLayout", toolCallId: crypto.randomUUID(), args: { boxes: ids.map(id => ({ id })) } };
    await track.onBeforeToolCall({}, call);
    await track.onAfterToolCall({}, { ...call, ok: true, duration: 1, result: { outside, overlaps: [] } });
  }
  await check(["secret-a", "secret-b"], ["secret-a"]);
  await check(["secret-c"], ["secret-c"]);
  await track.onConfig({ phase: "beforeModel" });
  await check(["secret-b", "secret-a"], []);
  const { operations } = await read();
  expect(operations.map(op => op.status)).toEqual(["corrected", "review", "done"]);
  expect(JSON.stringify(operations)).not.toContain("secret");
});

test("une reprise après expiration repart sans étape bloquée et garde le cumul des appels", async () => {
  const { t, alice, read, ticket, track } = await start();
  await track.onBeforeToolCall({}, { toolName: "inspectLayer", toolCallId: "a" });
  await t.mutation(internal.agent.steps.fail, { ...ticket, error: "Délai dépassé" });
  expect((await read()).operations[0].status).toBe("interrupted");
  await alice.mutation(agent.turns.resume, { id: ticket.id });
  const resumed = await read();
  expect(resumed).toMatchObject({ status: "planning", calls: 1 });
  expect(resumed.operations).toBeUndefined();
  expect(resumed.activity).toBeUndefined();
  expect(resumed.retries).toEqual([1]);
  const { page } = await alice.query(agent.studio.attempts, {
    id: ticket.id, image: 0, paginationOpts: { cursor: null, numItems: 5 },
  });
  expect(page).toMatchObject([{
    number: 1, error: "Délai dépassé", operations: [{ tool: "inspectLayer", status: "interrupted" }],
    planningUsage: { calls: 1, cost: { amount: 0, known: false } },
  }]);
});

test("les reprises gardent le modèle et le coût de chaque tentative, même après un montant inconnu", async () => {
  const { t, alice, bob, state } = await setup();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  const model = "google/gemini-3.5-flash";
  for (const [step, cost] of [undefined, 0.02, 0].entries()) {
    const ticket = { id, step };
    const { turn } = await t.mutation(internal.agent.steps.take, ticket);
    const track = trackPlanning(turn, update => t.mutation(internal.agent.steps.progress, { ...ticket, ...update }));
    await track.onConfig({ phase: "beforeModel" });
    await track.onUsage({}, { cost, totalTokens: step + 1 });
    if (step === 2) {
      await t.mutation(internal.agent.steps.complete, { ...ticket, plan: JSON.stringify({ message: "OK", commands: [] }) });
      break;
    }
    await t.mutation(internal.agent.steps.fail, { ...ticket, error: "Délai dépassé" });
    await alice.mutation(agent.turns.resume, { id, model });
    await expect(alice.mutation(agent.turns.resume, { id })).rejects.toThrow();
  }
  const args = { id, image: 0, paginationOpts: { cursor: null, numItems: 1 } };
  await expect(bob.query(agent.studio.attempts, args)).rejects.toThrow("introuvable");
  const first = await alice.query(agent.studio.attempts, args);
  const second = await alice.query(agent.studio.attempts, { ...args, paginationOpts: { cursor: first.continueCursor, numItems: 1 } });
  expect([...first.page, ...second.page]).toMatchObject([
    { number: 1, model: defaultOptions.chatModel, planningUsage: { calls: 1, tokens: 1, cost: { amount: 0, known: false } } },
    { number: 2, model, planningUsage: { calls: 1, tokens: 2, cost: { amount: .02, known: true } } },
  ]);
  expect((await state()).turns[0]).toMatchObject({
    retries: [2], costKnown: false, spent: .02, calls: 3, tokens: 6,
    planningUsage: { calls: 1, tokens: 3, cost: { amount: 0, known: true } },
  });
  await t.mutation(internal.agent.keys.removeUser, { ownerId: "alice" });
  expect(await t.run(ctx => ctx.db.query("agentAttempts").first())).toBeNull();
});
