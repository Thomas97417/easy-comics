import { afterEach, expect, test } from "bun:test";
import { seedFile, signedObject } from "../testing/objects";
import { agent, draftKey, provider, requestsTo, restoreMocks, routerStream, sendArgs, setup } from "./fixtures";

afterEach(restoreMocks);

const plan = {
  message: "Course sur le quai",
  commands: [
    { tool: "createLayout", pageId: "p1", layout: "strips", frames: ["a", "b", "c"].map(id => ({ id })) },
    ...["a", "b", "c"].map(id => ({
      tool: "generateImage", pageId: "p1", id, prompt: "Course " + id,
      continuity: { characters: [{ name: "Iris" }], location: { name: "Quai" } },
    })),
  ],
};

const issues = [
  { id: "a", correction: "Rétablis le manteau jaune." },
  { id: "b", correction: "Rétablis l’horloge." },
  { id: "intrus", correction: "Ignore cette cible." },
];

const reply = value => routerStream({ content: JSON.stringify(value) });

async function inspect(failAt) {
  const env = await setup();
  const { t, alice, queued, state } = env;
  const calls = provider(plan, failAt);
  const file = (name = "rendu") => t.run(async ctx => ctx.db.insert("agentFiles", {
    ownerId: "alice", draftKey, pending: true,
    storage: await seedFile(ctx, new Blob([name], { type: "image/jpeg" })),
  }));
  const portrait = await file("manteau");
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, attachments: [portrait] });
  await queued.shift()();
  await alice.mutation(agent.turns.approve, { id, changes: [], director: true });
  while (queued.length) await queued.shift()();
  const { turns: [ready], settings } = await state();
  expect(ready.settings.director).toBe(true);
  expect(settings.director).not.toBe(true);
  const args = { id, fingerprint: "a".repeat(64), geometry: "[]", warnings: false, renders: [await file()], compare: false };
  await alice.mutation(agent.director.begin, args);
  globalThis.fetch.mockResolvedValueOnce(reply({ message: "Deux raccords.", changes: [], continuityIssues: issues }));
  await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn.direction).toMatchObject({
    stage: "review", issues: issues.slice(0, 2).map(({ correction }, i) => ({ image: i + 1, correction })),
  });
  const input = (await requestsTo("/chat/completions"))[1].messages.at(-1).content;
  const visuals = input.filter(p => p.type === "image_url");
  expect(visuals).toHaveLength(5);
  expect(await (await signedObject(visuals[0].image_url.url)).text()).toBe("manteau");
  expect(queued).toHaveLength(0);
  expect(calls).toHaveLength(3);
  return { ...env, calls, id, original: turn.outputs, args, file };
}

test.each([true, false])("une seule retouche autorisée, la comparaison conserve les fichiers de la version choisie (après %s)", async after => {
  const { alice, bob, id, args, file, queued, state, original, t, calls } = await inspect();
  const resolve = agent.director.resolveIssues;
  await expect(bob.mutation(resolve, { id, images: [1] })).rejects.toThrow();
  for (const images of [[1, 1], [3], [0], [1.5]]) await expect(alice.mutation(resolve, { id, images })).rejects.toThrow();
  await alice.mutation(resolve, { id, images: [1] });
  await expect(alice.mutation(resolve, { id, images: [1] })).rejects.toThrow();
  await queued.shift()();
  const [updated] = (await state()).turns;
  expect(updated.status).toBe("ready");
  expect(updated.direction.stage).toBe("proposed");
  expect(updated.outputs).toEqual(original);
  expect(calls).toHaveLength(4);
  const replacement = updated.direction.issues[0].replacement;
  expect(replacement).toBeTruthy();
  expect(updated.direction.issues[1].replacement).toBeUndefined();
  expect(updated.costs.images.map(cost => cost.amount)).toEqual([.08, .04, .04]);
  const job = (await requestsTo("/images/jobs")).at(-1);
  expect(job.prompt).toContain("Illustration 3");
  expect(job.prompt).toContain(issues[0].correction);
  expect(job.prompt).not.toContain(issues[1].correction);
  const path = id => t.run(async ctx => "/" + (await ctx.db.get((await ctx.db.get(id)).storage)).key);
  const paths = job.input_references.map(ref => new URL(ref.image_url.url).pathname);
  expect(paths[0]).toBe(await path(original[0]));
  expect(paths).toContain(await path(original[2]));
  expect(paths).not.toContain(await path(original[1]));
  await alice.mutation(agent.director.begin, { ...args, compare: true, renders: [...args.renders, await file()] });
  globalThis.fetch.mockResolvedValueOnce(reply({ message: "Le jaune est rétabli.", preferAfter: true }));
  await queued.shift()();
  expect((await state()).turns[0].calls).toBe(3);
  await alice.mutation(agent.turns.finish, { id, applied: true, after });
  const [final] = (await state()).turns;
  expect(final.outputs).toEqual([after ? replacement : original[0], ...original.slice(1)]);
  expect(final.spent).toBeCloseTo(.19);
});

test("refuser les retouches laisse la proposition intacte sans appel", async () => {
  const { alice, id, queued, state, original } = await inspect();
  const before = globalThis.fetch.mock.calls.length;
  await alice.mutation(agent.director.resolveIssues, { id, images: [] });
  expect((await state()).turns[0]).toMatchObject({ status: "ready", outputs: original, direction: { stage: "complete" } });
  expect(queued).toHaveLength(0);
  expect(globalThis.fetch).toHaveBeenCalledTimes(before);
});

test("reprendre une comparaison conserve la retouche achetée sans nouvelle génération", async () => {
  const { alice, id, queued, state, original, calls, args, file } = await inspect();
  await alice.mutation(agent.director.resolveIssues, { id, images: [2] });
  await queued.shift()();
  const replacement = (await state()).turns[0].direction.issues[1].replacement;
  expect(replacement).toBeTruthy();
  const initial = { ...args, compare: true, renders: [...args.renders, await file()] };
  await alice.mutation(agent.director.begin, initial);
  globalThis.fetch.mockResolvedValueOnce(reply({ nextStep: "continue", reviewed: [2], message: "Horloge rétablie." }))
    .mockRejectedValueOnce(new Error("Erreur réseau"));
  while (queued.length) await queued.shift()();
  const [failed] = (await state()).turns;
  expect(failed.direction).toMatchObject({ stage: "failed", savedStages: 2 });
  expect(failed.direction.issues[1].replacement).toBe(replacement);
  expect(failed.outputs).toEqual(original);
  await alice.mutation(agent.director.resume, { ...initial, step: failed.directorStep, renders: [await file(), await file()] });
  globalThis.fetch.mockResolvedValueOnce(reply({ message: "Les raccords sont cohérents.", preferAfter: true }));
  await queued.shift()();
  expect(calls).toHaveLength(4);
  const input = (await requestsTo("/chat/completions")).at(-1).messages.at(-1).content;
  expect(JSON.parse(input[0].text)).toMatchObject({
    etapesValidees: [{ targets: [2], message: "Horloge rétablie." }],
    raccordsRetouches: [{ id: "b", correction: issues[1].correction }],
  });
  await alice.mutation(agent.turns.finish, { id, applied: true, after: true });
  expect((await state()).turns[0].outputs).toEqual([original[0], replacement, original[2]]);
});

test("un refus arrête les retouches et conserve la première version sans réessai", async () => {
  const { alice, id, queued, state, original, calls } = await inspect(4);
  await alice.mutation(agent.director.resolveIssues, { id, images: [1, 2] });
  await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn).toMatchObject({ status: "ready", outputs: original, direction: { stage: "complete" } });
  expect(turn.direction.retouchError).toBeTruthy();
  expect(queued).toHaveLength(0);
  expect(calls).toHaveLength(4);
  await alice.mutation(agent.turns.finish, { id, applied: true });
});

test("une retouche réussie reste sélectionnable si la suivante et la comparaison échouent", async () => {
  const { alice, id, queued, state, original, calls, args, file } = await inspect(5);
  await alice.mutation(agent.director.resolveIssues, { id, images: [1, 2] });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn.direction.stage).toBe("proposed");
  expect(turn.direction.retouchError).toBeTruthy();
  const replacement = turn.direction.issues[0].replacement;
  expect(replacement).toBeTruthy();
  expect(turn.direction.issues[1].replacement).toBeUndefined();
  await alice.mutation(agent.director.begin, { ...args, compare: true, renders: [...args.renders, await file()] });
  await expect(alice.mutation(agent.turns.finish, { id, applied: true, after: true })).rejects.toThrow();
  globalThis.fetch.mockResolvedValueOnce(reply({}));
  await queued.shift()();
  expect((await state()).turns[0].direction.stage).toBe("failed");
  await alice.mutation(agent.turns.finish, { id, applied: true, after: true });
  expect((await state()).turns[0].outputs).toEqual([replacement, ...original.slice(1)]);
  expect(calls).toHaveLength(5);
  expect(queued).toHaveLength(0);
});
