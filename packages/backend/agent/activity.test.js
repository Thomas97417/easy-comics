import { afterEach, expect, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { trackPlanning } from "../convex/agent/progress";
import { agent, restoreMocks, sendArgs, setup } from "./fixtures";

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
  expect(snapshot.operations).toEqual([{ tool: "inspectPage", status: "running", startedAt: expect.any(Number) }]);
  expect(snapshot.activity).toEqual([]);
  await track.onBeforeToolCall({}, second);
  await track.onAfterToolCall({}, { ...second, ok: true, duration: 12, result: { error: "secret" } });
  const partial = await read();
  expect(partial.operations).toEqual([
    snapshot.operations[0],
    { tool: "inspectPage", startedAt: expect.any(Number), status: "review", durationMs: 12 },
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
});
