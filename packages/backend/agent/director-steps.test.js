import { expect, spyOn, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { providerTimeout } from "../convex/agent/generation";
import { seedFile } from "../testing/objects";
import { agent, draftKey, respond, routerStream, sendArgs, setup } from "./fixtures";
import { defaultOptions, defaultOptionsByProvider } from "./models";
import { setupSubscriptions, subscriber } from "./subscription-fixtures";

setupSubscriptions();
const plan = {
  message: "Course", commands: [
    { tool: "generateImage", pageId: "p1", id: "sky", prompt: "Course", bounds: { x: 10, y: 10, width: 900, height: 900 } },
    { tool: "addEffect", pageId: "p1", id: "rain", effect: { pattern: "rain" }, opacity: 60 },
    { tool: "addSound", pageId: "p1", id: "sound", text: "BOUM", rotation: 0 },
  ],
};
const rain = { message: "Pluie renforcée", changes: [{ id: "rain", opacity: 75 }], nextStep: "continue" };
const sound = { message: "Son incliné", changes: [{ id: "sound", rotation: 15 }], nextStep: "continue" };
const done = { message: "Cadrage vérifié", changes: [], nextStep: "finish" };
const compare = { message: "B est plus lisible.", preferAfter: true, nextStep: "finish" };
const partial = { message: "Cadrage stable", reviewed: [1], nextStep: "continue" };
const response = value => routerStream({ content: JSON.stringify(value) }, .01);
const data = call => JSON.parse(call.messages.at(-1).content[0].text);

async function ready(included = false) {
  const env = await (included ? subscriber() : setup());
  const { t, alice, state } = env;
  const file = (ownerId = "alice", pending = true) => t.run(async ctx => ctx.db.insert("agentFiles", {
    ownerId, draftKey, pending, storage: await seedFile(ctx, new Blob(["page"], { type: "image/jpeg" })),
  }));
  const original = await file("alice", false);
  const settings = { ...(included ? defaultOptionsByProvider.trame : defaultOptions), director: true, direct: true };
  const id = await t.run(async ctx => {
    const active = await ctx.db.insert("agentTurns", {
      ...sendArgs, ownerId: "alice", status: "ready", plan: JSON.stringify(plan), outputs: [original],
      settings, cards: [], step: 0, running: false, spent: 0, costKnown: true,
    });
    await ctx.db.insert("agentThreads", { ownerId: "alice", draftKey, active, settings, working: false });
    return active;
  });
  const input = { id, compare: false, fingerprint: "a".repeat(64), renders: [await file()], geometry: "[]", warnings: false };
  const both = async () => ({ ...input, compare: true, renders: [await file(), await file()], afterFingerprint: "b".repeat(64) });
  const current = async () => (await state()).turns[0];
  return { ...env, id, input, both, original, current, file };
}

test("le Directeur fractionne l’analyse et la comparaison, chaque tâche dispose de son propre délai", async () => {
  const { alice, input, both, queued, current, original, timeouts, t, id } = await ready();
  const calls = respond(rain, sound, done, partial, { ...partial, reviewed: [2], message: "Pluie plus visible" }, compare);
  const start = Date.now();
  const clock = spyOn(Date, "now").mockReturnValue(start);
  await alice.mutation(agent.director.begin, input);
  for (let i = 1; i <= 6; i++) {
    if (i === 4) await alice.mutation(agent.director.begin, { ...await both(), warnings: true });
    const stale = timeouts.at(-1);
    expect(queued).toHaveLength(1);
    await queued.shift()();
    clock.mockReturnValue(start + i * (providerTimeout - 5000));
    await stale();
    const turn = await current();
    expect(turn.direction.savedStages).toBe(i);
    expect(turn.calls).toBe(i);
    expect(turn.outputs).toEqual([original]);
    expect(turn.plan).toBe(JSON.stringify(plan));
    if (i < 3) {
      expect(turn.direction.plan).toBeUndefined();
      expect(JSON.stringify(turn)).not.toContain(rain.message);
    }
  }
  expect(calls).toHaveLength(6);
  expect(setTimeout.mock.calls.filter(([, ms]) => ms === providerTimeout)).toHaveLength(6);
  expect(data(calls[1]).commandes[1].opacity).toBe(75);
  expect(data(calls[2]).commandes[2].rotation).toBe(15);
  expect(data(calls[3]).etapesValidees).toBeUndefined();
  expect(data(calls[5]).etapesValidees.map(c => c.targets)).toEqual([[1], [2]]);
  const last = await current();
  expect(last.direction).toMatchObject({ stage: "complete", preferAfter: false, verdict: compare.message });
  expect(JSON.parse(last.direction.plan).commands[1].opacity).toBe(75);
  expect(last.operations.map(op => op.status)).toEqual(Array(6).fill("done"));
  expect(last.tokens).toBe(900);
  expect(last.spent).toBeCloseTo(.21);
  expect((await t.run(ctx => ctx.db.get(id))).directorCheckpoint).toBeUndefined();
  expect(queued).toHaveLength(0);
});

test("annuler les corrections en cours d’analyse évite de comparer deux versions identiques", async () => {
  const { alice, input, queued, current } = await ready();
  const calls = respond(rain, {
    ...rain, reviewed: [3], message: "La pluie initiale laisse le son lisible.", changes: [{ id: "rain", opacity: 60 }],
  }, done);
  await alice.mutation(agent.director.begin, input);
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(3);
  expect(data(calls[2]).commandes).toEqual(plan.commands);
  const { direction } = await current();
  expect(direction.stage).toBe("complete");
  expect(direction.plan).toBeUndefined();
});

test("un raccord signalé avant la pause attend toujours la confirmation de l’auteur", async () => {
  const { alice, id, input, queued, current, original } = await ready();
  const issue = { id: "sky", correction: "Retrouver la couleur initiale du casque." };
  const calls = respond({ ...done, nextStep: "continue", continuityIssues: [issue] }, done);
  await alice.mutation(agent.director.begin, input);
  await queued.shift()();
  await alice.mutation(agent.director.pause, { id });
  await queued.shift()();
  const paused = await current();
  expect(paused.direction.issues).toBeUndefined();
  await alice.mutation(agent.director.resume, { ...input, step: paused.directorStep });
  await queued.shift()();
  expect(data(calls[1]).raccordsSignales).toEqual([issue]);
  expect((await current()).direction).toMatchObject({
    stage: "review", issues: [{ image: 1, correction: issue.correction }],
  });
  await alice.mutation(agent.director.resolveIssues, { id, images: [] });
  expect(await current()).toMatchObject({ outputs: [original], direction: { stage: "complete" } });
  expect(queued).toHaveLength(0);
  expect(calls).toHaveLength(2);
});

test("une erreur réseau reprend la correction sur le dernier brouillon vérifié, même après expiration des aperçus", async () => {
  const { alice, bob, input, file, queued, current, id, t, original } = await ready();
  const calls = respond(rain, undefined, { ...sound, nextStep: "finish" });
  await alice.mutation(agent.director.begin, input);
  while (queued.length) await queued.shift()();
  const failed = await current();
  expect(failed.direction).toMatchObject({ stage: "failed", savedStages: 1 });
  expect((await alice.query(agent.studio.conversations, { draftKey }))[0]).toMatchObject({
    working: false, pendingStatus: "failed", completion: { status: "failed", unread: true },
  });
  expect(failed.direction.plan).toBeUndefined();
  expect(failed.costKnown).toBe(false);
  // Simulate the pending preview having been removed by the expiration job.
  await t.run(ctx => ctx.db.delete(input.renders[0]));
  await alice.mutation(agent.director.begin, input);
  const step = failed.directorStep;
  const resume = agent.director.resume;
  await expect(alice.mutation(resume, { ...input, step })).rejects.toThrow("expiré");
  const args = { ...input, step, model: "google/gemini-3.5-flash", renders: [await file()] };
  await expect(bob.mutation(resume, args)).rejects.toThrow();
  await expect(alice.mutation(resume, { ...args, renders: [await file("bob")] })).rejects.toThrow();
  await expect(alice.mutation(resume, { ...args, fingerprint: "c".repeat(64) })).rejects.toThrow("changé");
  await expect(alice.mutation(resume, { ...args, compare: true })).rejects.toThrow();
  expect(queued).toHaveLength(0);
  await alice.mutation(resume, args);
  await expect(alice.mutation(resume, args)).rejects.toThrow();
  await t.mutation(internal.agent.director.finish, { id, step, error: "Obsolète" });
  await queued.shift()();
  expect(calls).toHaveLength(3);
  expect(calls[2].model).toBe(args.model);
  expect(data(calls[2]).etapesValidees).toEqual([{ targets: [2], message: rain.message }]);
  const result = await current();
  expect(result.direction).toMatchObject({ stage: "proposed", model: args.model, savedStages: 2 });
  expect(result.outputs).toEqual([original]);
  expect(result.settings.chatModel).toBe(defaultOptions.chatModel);
  expect(JSON.parse(result.direction.plan).commands).toMatchObject([{}, { opacity: 75 }, { rotation: 15 }]);
  expect(result.spent).toBeCloseTo(.04);
});

test.each([true, false])("la reprise conserve les alertes (%s), refuse un autre rendu et ignore une réponse tardive", async warnings => {
  const { alice, input, both, queued, current, t, id, timeouts } = await ready();
  const calls = respond({ ...rain, nextStep: "finish" }, partial, compare);
  await alice.mutation(agent.director.begin, input);
  await queued.shift()();
  const proposal = (await current()).direction.plan;
  await alice.mutation(agent.director.begin, { ...await both(), warnings });
  await queued.shift()();
  const step = (await current()).directorStep;
  const ticket = { id, step };
  const director = internal.agent.director;
  await t.mutation(director.take, ticket);
  expect(await t.mutation(director.admit, ticket)).toBe(true);
  expect(await t.mutation(director.admit, ticket)).toBe(false);
  await timeouts.at(-1)();
  const failed = await current();
  expect(failed.direction).toMatchObject({ stage: "failed", savedStages: 2, plan: proposal });
  expect(failed.costKnown).toBe(false);
  await t.mutation(director.finish, { ...ticket, message: "En retard", preferAfter: false, cost: 50 });
  await expect(alice.mutation(agent.director.resume, { ...input, step })).rejects.toThrow();
  await expect(alice.mutation(agent.director.resume, { ...await both(), step, afterFingerprint: "c".repeat(64) })).rejects.toThrow("changé");
  await alice.mutation(agent.director.resume, { ...await both(), step });
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(3);
  expect(data(calls[2]).etapesValidees).toEqual([{ targets: [1], message: partial.message }]);
  expect(data(calls[2]).correctionsProposees).toBe(rain.message);
  const final = await current();
  expect(final.direction).toMatchObject({ stage: "complete", plan: proposal, preferAfter: !warnings, savedStages: 3 });
  expect(final.spent).toBeCloseTo(.06);
  expect(final.calls).toBe(4);
});

test("une pause avant l’appel bloque la réservation, la reprise vérifie le quota à chaque étape", async () => {
  process.env.TRAME_MONTHLY_USD = "0.02";
  const { t, alice, bob, input, queued, current, usage, id } = await ready(true);
  const calls = spyOn(globalThis, "fetch").mockResolvedValueOnce(response(rain))
    .mockResolvedValueOnce(response(sound)).mockResolvedValueOnce(response(done));
  await alice.mutation(agent.director.begin, input);
  const ticket = { id, step: 1 };
  await t.mutation(internal.agent.director.take, ticket);
  await expect(bob.mutation(agent.director.pause, { id })).rejects.toThrow();
  await alice.mutation(agent.director.pause, { id });
  expect(await t.mutation(internal.agent.director.admit, ticket)).toBe(false);
  await queued.shift()();
  expect(calls).not.toHaveBeenCalled();
  expect((await usage()).remaining).toBe(100);
  expect((await current()).direction.stage).toBe("paused");
  await alice.mutation(agent.director.resume, { ...input, step: 1 });
  while (queued.length) await queued.shift()();
  const failed = await current();
  expect(failed.direction).toMatchObject({ stage: "failed", savedStages: 2, error: expect.stringContaining("Quota Trame") });
  expect(failed.calls).toBe(2);
  expect(failed.spent).toBe(0);
  expect((await usage()).remaining).toBe(0);
  const args = { ...input, step: failed.directorStep };
  await expect(alice.mutation(agent.director.resume, args)).rejects.toThrow("Quota Trame");
  await alice.mutation(agent.director.resume, { ...args, model: defaultOptions.chatModel });
  await queued.shift()();
  expect(calls).toHaveBeenCalledTimes(3);
  expect((await usage()).remaining).toBe(0);
  expect(await current()).toMatchObject({ calls: 3, spent: .01, direction: { stage: "proposed", savedStages: 3 } });
});

test("la pause pendant un appel garde son résultat et attend l’auteur avant de poursuivre", async () => {
  const { alice, input, both, queued, current, id } = await ready();
  const pauseDuring = reply => async () => {
    await alice.mutation(agent.director.pause, { id });
    return response(reply);
  };
  const calls = spyOn(globalThis, "fetch").mockImplementationOnce(pauseDuring(rain))
    .mockImplementationOnce(pauseDuring(done)).mockImplementationOnce(pauseDuring(compare));
  await alice.mutation(agent.director.begin, input);
  await queued.shift()();
  expect(queued).toHaveLength(0);
  expect((await current()).direction).toMatchObject({ stage: "paused", savedStages: 1 });
  const conversation = async () => (await alice.query(agent.studio.conversations, { draftKey }))[0];
  const thread = await conversation();
  expect(thread).toMatchObject({ working: false, pendingStatus: "paused", completion: { status: "paused", unread: true } });
  await alice.mutation(agent.studio.markCompletionRead, { draftKey, completionId: thread.completion.id });
  expect(await conversation()).toMatchObject({ pendingStatus: "paused", completion: { unread: false } });
  await alice.mutation(agent.director.resume, { ...input, step: 1 });
  const running = await conversation();
  expect(running.working).toBe(true);
  expect(running.pendingStatus).toBeUndefined();
  expect(running.completion).toBeUndefined();
  await queued.shift()();
  const second = await conversation();
  expect(second.completion.id).not.toBe(thread.completion.id);
  expect(second.completion).toMatchObject({ status: "paused", unread: true });
  const paused = (await current()).direction;
  expect(paused).toMatchObject({ stage: "paused", savedStages: 2 });
  expect(JSON.parse(paused.plan).commands[1].opacity).toBe(75);
  await alice.mutation(agent.director.begin, await both());
  expect(queued).toHaveLength(0);
  await alice.mutation(agent.director.resume, { ...await both(), step: 2 });
  expect((await conversation()).working).toBe(true);
  await queued.shift()();
  expect(calls).toHaveBeenCalledTimes(3);
  expect(await current()).toMatchObject({ settings: { direct: false }, direction: { stage: "complete", preferAfter: true } });
  expect(queued).toHaveLength(0);
});

test.each([
  [rain], [{ ...rain, changes: [], message: "Suite" }],
  [{ ...rain, reviewed: [99] }], [{ ...rain, changes: [{ id: "sky", prompt: "Remplacer" }] }],
  [{ ...rain, nextStep: "acheter" }], [{ ...done, reviewed: [99] }],
])("aucune boucle ni correction invalide n’écrase une étape sauvegardée (%j)", async invalid => {
  const { alice, t, input, queued, current, id } = await ready();
  const calls = respond(rain, invalid);
  await alice.mutation(agent.director.begin, input);
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(2);
  expect((await current()).direction).toMatchObject({ stage: "failed", savedStages: 1 });
  const turn = await t.run(ctx => ctx.db.get(id));
  expect(JSON.parse(turn.directorCheckpoint.plan).commands[1].opacity).toBe(75);
  await alice.mutation(agent.turns.finish, { id, applied: false });
  expect((await t.run(ctx => ctx.db.get(id))).directorCheckpoint).toBeUndefined();
  await expect(alice.mutation(agent.director.resume, { ...input, step: turn.step })).rejects.toThrow();
});

test("une comparaison qui répète un contrôle s’arrête même si son avis change", async () => {
  const { alice, input, both, queued, current } = await ready();
  const calls = respond({ ...rain, nextStep: "finish" }, partial, { ...partial, message: "Autre avis", preferAfter: true });
  await alice.mutation(agent.director.begin, input);
  await queued.shift()();
  await alice.mutation(agent.director.begin, await both());
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(3);
  const failed = await current();
  expect(failed.direction).toMatchObject({ stage: "failed", savedStages: 2, error: expect.stringContaining("boucle") });
  expect(failed.direction.preferAfter).toBeUndefined();
});
