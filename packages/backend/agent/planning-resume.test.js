import { afterEach, expect, spyOn, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { providerTimeout } from "../convex/agent/generation";
import { agent, draftKey, respond, restoreMocks, routerStream, routerText, sendArgs, setup } from "./fixtures";
import { defaultOptions } from "./models";

afterEach(restoreMocks);
const start = {
  message: "Deux cases pour le port", nextStep: "lettering",
  commands: [{ tool: "createLayout", pageId: "p1", layout: "split", frames: [{ id: "a" }, { id: "b" }] }],
};
const end = {
  message: "La pluie commence", nextStep: "finish",
  commands: [{ tool: "addEffect", pageId: "p1", panelId: "b", id: "pluie", effect: { pattern: "rain" } }],
};
const response = (plan, cost = .01) => routerStream({ content: JSON.stringify(plan) }, cost);

test("un appel expiré conserve la dernière étape et sa réponse tardive ne déclenche aucune relance", async () => {
  const { alice, state, queued } = await setup();
  const calls = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(response(start))
    .mockImplementationOnce(async () => {
      const [expire] = setTimeout.mock.calls.findLast(([, delay]) => delay === providerTimeout);
      expire();
      return response(end);
    })
    .mockResolvedValueOnce(response(end));
  const id = await alice.mutation(agent.turns.send, sendArgs);
  while (queued.length) await queued.shift()();
  const [failed] = (await state()).turns;
  expect(failed).toMatchObject({ status: "failed", savedStages: 1, error: expect.stringContaining("Délai") });
  expect(failed.plan).toBeUndefined();
  expect(calls).toHaveBeenCalledTimes(2);
  await alice.mutation(agent.turns.resume, { id });
  await queued.shift()();
  expect(calls).toHaveBeenCalledTimes(3);
  const [ready] = (await state()).turns;
  expect(ready.status).toBe("ready");
  expect(JSON.parse(ready.plan).commands).toEqual([...start.commands, ...end.commands]);
});

test("un échec réseau reprend la préparation avec le nouveau modèle et conserve la mémoire et le titre", async () => {
  const { t, alice, state, queued } = await setup();
  const narrative = [{ pageId: "p1", fingerprint: "a".repeat(64), illustrated: false, excerpt: "Au port" }];
  const summary = "Le retour de la barque";
  const title = "Une nuit au port";
  const calls = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(response({ ...start, memory: [{ page: 1, summary }], conversationTitle: title }))
    .mockRejectedValueOnce(new Error("Erreur réseau"))
    .mockResolvedValueOnce(response(end, .05));
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, narrative });
  while (queued.length) await queued.shift()();
  const failed = await state();
  expect(failed.turns[0]).toMatchObject({ status: "failed", savedStages: 1, calls: 2 });
  expect(failed.turns[0].plan).toBeUndefined();
  expect(JSON.stringify(failed)).not.toContain(summary);
  expect(calls).toHaveBeenCalledTimes(2);
  const model = "google/gemini-3.5-flash";
  await alice.mutation(agent.turns.resume, { id, model });
  await queued.shift()();
  expect(calls).toHaveBeenCalledTimes(3);
  const retry = await new Request(...calls.mock.calls[2]).json();
  expect(retry.model).toBe(model);
  expect(retry.tools).toBeUndefined();
  expect(routerText(retry.messages.at(-1))).not.toContain(summary);
  expect(routerText(retry.messages.at(-1))).toContain("Deux cases pour le port");
  const ready = await state();
  expect(ready.memory[0].summary).toBe(summary);
  expect((await alice.query(agent.studio.conversations, { draftKey }))[0].title).toBe(title);
  const [turn] = ready.turns;
  expect(turn).toMatchObject({ status: "ready", calls: 3, costKnown: false, retries: [1], planningUsage: { calls: 1 } });
  expect(turn.spent).toBeCloseTo(.06);
  expect(turn.operations.map(op => op.status)).toEqual(["done", "done", "done"]);
  expect(JSON.parse(turn.plan).commands).toEqual([...start.commands, ...end.commands]);
  const attempt = await t.run(ctx => ctx.db.query("agentAttempts").first());
  expect(attempt.model).toBe(defaultOptions.chatModel);
  expect(attempt.operations.at(-1).status).toBe("interrupted");
  expect(JSON.stringify(attempt)).not.toContain(summary);
});

test("l’arrêt durant un appel conserve son étape validée et attend une reprise explicite", async () => {
  const { alice, bob, state, queued, timeouts } = await setup();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await expect(bob.mutation(agent.steps.pause, { id })).rejects.toThrow("introuvable");
  const calls = spyOn(globalThis, "fetch").mockImplementationOnce(async () => {
    await alice.mutation(agent.steps.pause, { id });
    return response(start);
  }).mockResolvedValueOnce(response(end));
  await queued.shift()();
  expect(queued).toHaveLength(0);
  await timeouts[0]();
  expect(calls).toHaveBeenCalledTimes(1);
  expect((await state()).turns[0]).toMatchObject({
    status: "failed", pauseRequested: true, savedStages: 1, calls: 1, spent: .01,
  });
  const [thread] = await alice.query(agent.studio.conversations, { draftKey });
  expect(thread).toMatchObject({ working: false, pendingStatus: "paused", completion: { status: "paused", unread: true } });
  expect((await alice.query(agent.studio.recentCompletions, {})).items).toEqual([]);
  await alice.mutation(agent.studio.markCompletionRead, { draftKey, completionId: thread.completion.id });
  expect((await alice.query(agent.studio.conversations, { draftKey }))[0]).toMatchObject({
    pendingStatus: "paused", completion: { unread: false },
  });
  await alice.mutation(agent.turns.resume, { id });
  await queued.shift()();
  expect((await state()).turns[0]).toMatchObject({ status: "ready", calls: 2, spent: .02 });
  expect((await alice.query(agent.studio.conversations, { draftKey }))[0].completion).toMatchObject({ status: "ready", unread: true });
});

test("une pause avant la réservation de quota empêche le paiement et conserve le dernier découpage", async () => {
  const { alice, t, state, queued } = await setup();
  const calls = respond(start, end);
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  const ticket = { id, step: 1 };
  const { take, progress, complete } = internal.agent.steps;
  await t.mutation(take, ticket);
  await alice.mutation(agent.steps.pause, { id });
  expect(await t.mutation(progress, {
    ...ticket, calls: 2, tokens: 150, spent: .01, costKnown: false, partial: "",
  })).toBe(false);
  expect(await t.mutation(complete, { ...ticket, plan: JSON.stringify({ message: "Obsolète", commands: [] }) })).toBe(false);
  await queued.shift()();
  expect(calls).toHaveLength(1);
  expect((await state()).turns[0]).toMatchObject({ pauseRequested: true, savedStages: 1, calls: 1 });
  await alice.mutation(agent.turns.resume, { id });
  await queued.shift()();
  expect((await state()).turns[0].status).toBe("ready");
});

test("un arrêt pendant le dernier appel laisse la proposition à valider sans changer les réglages du fil", async () => {
  const { alice, state, queued } = await setup();
  const settings = { ...defaultOptions, direct: true, director: true };
  await alice.mutation(agent.studio.configure, { draftKey, settings });
  const id = await alice.mutation(agent.turns.send, sendArgs);
  spyOn(globalThis, "fetch").mockResolvedValueOnce(response(start)).mockImplementationOnce(async () => {
    await alice.mutation(agent.steps.pause, { id });
    return response(end);
  });
  while (queued.length) await queued.shift()();
  const thread = await state();
  expect(thread.settings).toMatchObject(settings);
  expect(thread.turns[0]).toMatchObject({ status: "ready", calls: 2, settings: { direct: false, director: false } });
  expect(thread.turns[0].savedStages).toBeUndefined();
  expect(thread.turns[0].pauseRequested).toBeUndefined();
});

test("écarter une préparation en pause supprime son point de reprise et neutralise la tâche en attente", async () => {
  const { alice, t, queued } = await setup();
  const calls = respond(start, end);
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await alice.mutation(agent.steps.pause, { id });
  await alice.mutation(agent.turns.finish, { id, applied: false });
  while (queued.length) await queued.shift()();
  const turn = await t.run(ctx => ctx.db.get(id));
  expect(turn.status).toBe("dismissed");
  expect(turn.checkpoint).toBeUndefined();
  expect(turn.pendingInput).toBeUndefined();
  await expect(alice.mutation(agent.turns.resume, { id })).rejects.toThrow("terminée");
  expect(calls).toHaveLength(1);
});

test("une correction en attente reste privée et ne remplace jamais le dernier plan vérifié", async () => {
  const { alice, t, state, queued } = await setup();
  const invalid = { ...end, commands: [{ ...end.commands[0], panelId: "introuvable-prive" }] };
  const calls = respond(start, invalid, end);
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await queued.shift()();
  const turn = await t.run(ctx => ctx.db.get(id));
  expect(turn.pendingInput).toBeString();
  expect(JSON.stringify(turn)).not.toContain("introuvable-prive");
  expect(JSON.stringify(await state())).not.toContain(turn.pendingInput);
  expect(JSON.parse(turn.checkpoint.plan).commands).toEqual(start.commands);
  await alice.mutation(agent.steps.pause, { id });
  expect((await t.run(ctx => ctx.db.get(id))).pendingInput).toBeUndefined();
  await alice.mutation(agent.turns.resume, { id });
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(3);
  expect(JSON.stringify(calls[2])).not.toContain("introuvable-prive");
  const [ready] = (await state()).turns;
  expect(ready.status).toBe("ready");
  expect(ready.operations.map(op => op.tool)).toEqual(["planArtwork", "planLettering", "proposeChanges"]);
});
