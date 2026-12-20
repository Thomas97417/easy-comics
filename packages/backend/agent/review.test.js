import { seedFile } from "../testing/objects";
import { afterEach, expect, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { messageImages } from "../convex/agent/review";
import { agent, draftKey, provider, restoreMocks, sendArgs, setup } from "./fixtures";
import { layoutBounds } from "./layout";
import { frameKey, reviewPlan } from "./review";
import { revisePlan, validatePlan } from "./validate";

afterEach(restoreMocks);

const context = JSON.parse(sendArgs.context);
const bounds = { x: 25, y: 30, width: 120, height: 70 };
const layer = (id, kind, parent) => ({ id, kind, name: id, bounds, locked: false, parent });
const plan = (...commands) => ({ message: "Modifications", commands });
const update = (id, patch) => ({ tool: "updateLayer", pageId: "p1", id, patch });
const retouch = (id) => ({ tool: "editImage", pageId: "p1", id, prompt: "Retouche " + id });
const input = {
  ...context,
  layers: [layer("a", "image"), layer("b", "image"), layer("line", "bubble")],
};
const dialogue = update("line", { text: "Plus vite !" });

test("l’historique retrouve les anciens dessins joints sans dupliquer les fichiers ni ajouter les sources de confirmation", () => {
  const legacy = {
    context: JSON.stringify({ ...input, selection: ["a"] }),
    sources: [{ layerId: "a", file: "original" }, { layerId: "b", file: "confirmation" }],
    attachments: ["manuel"],
    annotations: [{ label: "Découpage" }, { label: "Planche" }],
    annotationImages: [{ index: 0, file: "illustration" }, { index: 1, file: "manuel" }],
  };
  expect(messageImages(legacy)).toEqual([{ file: "original", name: "a" }, { file: "illustration", name: "Découpage" }]);
  expect(messageImages({ ...legacy, messageSources: [] })).toEqual([{ file: "illustration", name: "Découpage" }]);
});

test("le résumé appartient au découpage et disparaît si son prompt change", () => {
  const scene = "Le train entre en gare.";
  const prompt = "A train enters the station.";
  const proposal = plan(
    { tool: "generateImage", pageId: "p1", id: "train", bounds, scene, prompt },
    retouch("a"),
  );
  const { plan: checked, drawings } = validatePlan(proposal, input);
  expect(checked.commands[0].scene).toBe(scene);
  expect(drawings[0].prompt).toBe(prompt);
  expect(drawings[0]).not.toHaveProperty("scene");
  expect(revisePlan(checked, [{ index: 0, value: prompt }])).toEqual(checked);
  expect(revisePlan(checked, [{ index: 0, value: "A boat arrives." }]).commands[0]).not.toHaveProperty("scene");
});

test("les verrous de toute la hiérarchie sont vérifiés sans dépendre de la sélection", () => {
  const layers = [
    { ...layer("locked", "group"), locked: true }, layer("nested", "group", "locked"),
    layer("hidden", "image", "nested"), layer("parent", "group"), layer("line", "bubble", "parent"),
    { ...layer("title", "text", "parent"), locked: true }, layer("a", "image"),
  ];
  const validate = (...steps) => validatePlan(plan(...steps), { ...context, layers, selection: ["hidden"] });
  expect(validate(dialogue, retouch("a")).drawings).toHaveLength(1);
  expect(() => validate(retouch("hidden"))).toThrow("verrous");
  expect(() => validate(update("title", { text: "Fuite" }))).toThrow("verrous");
  expect(() => validate({ ...dialogue, pageId: "p2" })).toThrow();
  expect(() => validate({ tool: "groupLayers", pageId: "p1", id: "g", name: "Scène", ids: ["a", "parent"] }))
    .toThrow("verrous");
});

test("une case retirée conserve les coordonnées des autres et les dépendances sont réversibles", () => {
  const pageId = "suite";
  const page = { tool: "createPage", pageId, width: 800, height: 1200, name: "Suite" };
  const proposal = plan(page,
    { tool: "createLayout", pageId, layout: "split", frames: [{ id: "a" }, { id: "b" }] },
    { tool: "generateImage", pageId, id: "a", prompt: "Quai" },
    { ...update("a", { fit: "contain" }), pageId },
    { tool: "addBubble", pageId, id: "line", text: "Non", preset: "dialogue", bounds },
    { tool: "groupLayers", pageId, id: "g", name: "Début", ids: ["a", "line"] },
    { ...dialogue, pageId },
  );
  const all = reviewPlan(proposal);
  const review = (removed) => reviewPlan(proposal, undefined, removed);
  const partial = review(all.choose([frameKey("a"), "4"], false));
  expect(partial.count).toBe(1);
  expect(partial.plan.commands).toEqual([page, {
    tool: "createLayout", pageId, layout: "custom",
    frames: [{ id: "b", bounds: layoutBounds(page, "split")[1] }],
  }]);
  const empty = review(partial.choose(partial.keys, false));
  expect(empty.plan.commands).toEqual([]);
  const onlyFit = review(empty.choose(["3"], true));
  expect(onlyFit.count).toBe(3);
  expect(validatePlan(onlyFit.plan, context).drawings[0].id).toBe("a");
  expect(review(empty.choose(empty.keys, true)).plan).toEqual(proposal);
  expect(() => review(["99"])).toThrow();
});

test("la validation partielle ne transmet que la retouche acceptée avec sa source fournie à la confirmation", async () => {
  const { alice, state, queued, t } = await setup();
  const calls = provider(plan(retouch("a"), { ...retouch("b"), scene: "La lumière du quai change." }, dialogue));
  const original = await t.run(async (ctx) => ctx.db.insert("agentFiles", {
    draftKey, ownerId: "alice", storage: await seedFile(ctx, new Blob(["original"], { type: "image/jpeg" })),
  }));
  const id = await alice.mutation(agent.turns.send, {
    ...sendArgs, context: JSON.stringify({ ...input, selection: ["a"] }), sources: [{ layerId: "a", file: original }],
  });
  const messageImages = [{ file: original, name: "a" }];
  expect((await state()).turns[0].messageImages).toEqual(messageImages);
  await queued.shift()();
  const [approval] = (await state()).turns;
  expect(approval.status).toBe("approval");
  expect(JSON.parse(approval.plan).commands[1].scene).toBe("La lumière du quai change.");
  expect(approval.storyboardSource.layers.map((l) => l.id)).toEqual(["a", "b", "line"]);
  const args = { id, excluded: ["0"], changes: [{ index: 1, value: "Fond plus sombre" }] };
  await expect(alice.mutation(agent.turns.approve, args)).rejects.toThrow("introuvable");
  const file = await t.run(async (ctx) => ctx.db.insert("agentFiles", {
    draftKey, ownerId: "alice", storage: await seedFile(ctx, new Blob(["source"], { type: "image/jpeg" })),
  }));
  await expect(alice.mutation(agent.turns.approve, { ...args, sources: [{ layerId: "a", file }] }))
    .rejects.toThrow("inattendue");
  expect(calls).toHaveLength(0);
  await alice.mutation(agent.turns.approve, { ...args, sources: [{ layerId: "b", file }] });
  await queued.shift()();
  expect(calls).toHaveLength(1);
  expect(calls[0]).toContain("Calque b");
  expect(calls[0]).toContain("Fond plus sombre");
  const [ready] = (await state()).turns;
  expect(ready.status).toBe("ready");
  expect(ready.messageImages).toEqual(messageImages);
  expect(ready.attachments).toEqual([]);
  expect(JSON.parse(ready.plan).commands[0]).not.toHaveProperty("scene");
  expect(JSON.parse(ready.plan).commands.map((c) => c.id)).toEqual(["b", "line"]);
  expect(ready.outputs).toHaveLength(1);
  await expect(alice.mutation(agent.turns.finish, { id, applied: true, excluded: ["0", "1"] }))
    .rejects.toThrow("Aucun changement");
  await alice.mutation(agent.turns.finish, { id, applied: true, excluded: ["0"] });
  expect((await state()).turns[0]).toMatchObject({ status: "applied", excluded: ["0"], outputs: ready.outputs, messageImages });
  const next = await alice.mutation(agent.turns.send, { ...sendArgs, requestId: "later" });
  const job = await t.mutation(internal.agent.steps.take, { id: next, step: 0 });
  expect(JSON.parse(job.history[0].response).commands).toEqual([dialogue]);
});

test("retirer la dernière image valide le dialogue seul sans démarrer de génération", async () => {
  const { alice, queued, state, t } = await setup();
  const calls = provider(plan(retouch("a"), dialogue));
  const file = await t.run(async (ctx) => ctx.db.insert("agentFiles", {
    draftKey, ownerId: "alice", storage: await seedFile(ctx, new Blob(["source"], { type: "image/jpeg" })),
  }));
  const id = await alice.mutation(agent.turns.send, {
    ...sendArgs, context: JSON.stringify(input), sources: [{ layerId: "a", file }],
    annotations: [{ pageId: "p1", label: "Case", text: "Plus clair", studio: { layerId: "a" } }],
  });
  await queued.shift()();
  await expect(alice.mutation(agent.turns.approve, { id, changes: [], excluded: ["0", "1"] }))
    .rejects.toThrow("Aucun changement");
  await alice.mutation(agent.turns.approve, { id, changes: [], excluded: ["0"] });
  expect(queued).toHaveLength(0);
  expect(calls).toHaveLength(0);
  const [turn] = (await state()).turns;
  expect(turn).toMatchObject({ status: "ready", outputs: [] });
  expect(turn.messageImages).toEqual([{ file, name: "a" }]);
  expect(JSON.parse(turn.plan)).toEqual(plan(dialogue));
});
