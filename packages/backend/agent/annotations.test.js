import { afterEach, expect, test } from "bun:test";
import { agent, draftKey, provider, restoreMocks, routerText, sendArgs, setup } from "./fixtures";

afterEach(restoreMocks);

async function illustratedPreview() {
  const fixtures = await setup();
  const { alice, queued, state } = fixtures;
  const images = provider({
    message: "Une case et une réplique.",
    commands: [
      {
        tool: "generateImage", pageId: "p1", id: "c1", prompt: "Un terminal orange",
        bounds: { x: 10, y: 10, width: 900, height: 600 },
      },
      {
        tool: "addBubble", pageId: "p1", id: "b1", text: "Le terminal principal…", preset: "dialogue",
        bounds: { x: 40, y: 90, width: 320, height: 130 },
      },
    ],
  });
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await queued.shift()();
  const [preview] = (await state()).turns;
  expect(preview.status).toBe("ready");
  const annotations = [{
    sourceTurnId: id, pageId: "p1", commandIndex: 1, label: "Page 1 · Case 1 · Bulle 1", text: "Écourte la réplique.",
  }];
  return {
    ...fixtures, id, preview, images,
    followup: { ...sendArgs, requestId: crypto.randomUUID(), text: "", annotations },
  };
}

async function lastChat() {
  const requests = globalThis.fetch.mock.calls.map(([url, init]) => new Request(url, init));
  const body = await requests.findLast((request) => request.url.endsWith("/chat/completions")).json();
  return JSON.parse(routerText(body.messages[1]));
}

test("annoter un aperçu généré remplace seulement la proposition et garde les illustrations", async () => {
  const { alice, queued, state, images, id, preview, followup } = await illustratedPreview();
  const revision = { ...followup, revisionOf: id };
  await expect(alice.mutation(agent.turns.send, { ...revision, text: "Suite", annotations: [] }))
    .rejects.toThrow("déjà validé");
  await expect(alice.mutation(agent.turns.send, { ...revision, changes: [{ index: 1, value: "Autre texte" }] }))
    .rejects.toThrow("déjà validé");
  await alice.mutation(agent.turns.send, revision);
  await queued.shift()();
  const { turns } = await state();
  expect(turns[0]).toMatchObject({ status: "dismissed", plan: preview.plan, outputs: preview.outputs });
  expect(turns[1]).toMatchObject({ status: "approval", annotations: followup.annotations, outputs: [] });
  expect((await lastChat()).history.at(-1)).toMatchObject({
    sourceTurnId: id, revisionTarget: true, response: preview.plan,
  });
  expect(images).toHaveLength(1);
});

test("une annotation retrouve le découpage appliqué au-delà des six derniers échanges, dans son fil uniquement", async () => {
  const { t, alice, bob, queued, state, id, preview, images, followup } = await illustratedPreview();
  await alice.mutation(agent.turns.finish, { id, applied: true });
  const other = { draftKey, conversationKey: crypto.randomUUID() };
  await alice.mutation(agent.studio.createConversation, other);
  for (const [user, scope] of [[alice, other], [alice, { draftKey: crypto.randomUUID() }], [bob, {}]]) {
    await expect(user.mutation(agent.turns.send, { ...followup, ...scope })).rejects.toThrow("introuvable");
  }
  await t.run(async (ctx) => {
    const { _id, _creationTime, ...original } = await ctx.db.get(id);
    for (let i = 0; i < 7; i++) {
      await ctx.db.insert("agentTurns", {
        ...original, requestId: crypto.randomUUID(), text: "Autre échange " + i,
        plan: JSON.stringify({ message: "Réponse", commands: [] }), status: "answered", outputs: [],
      });
    }
  });
  await alice.mutation(agent.turns.send, followup);
  await queued.shift()();
  const { turns } = await state();
  expect(turns[0]).toMatchObject({ status: "applied", plan: preview.plan, outputs: preview.outputs });
  expect(turns.at(-1).annotations).toEqual(followup.annotations);
  const input = await lastChat();
  expect(input.annotations).toEqual(followup.annotations);
  const source = input.history.find((entry) => entry.sourceTurnId === id);
  expect(source).toMatchObject({ result: "applied", response: preview.plan });
  expect(source.revisionTarget).toBeUndefined();
  expect(images).toHaveLength(1);
});

test("l’atelier transmet les points, le calque et la commande à l’agent sans découpage préalable", async () => {
  const { alice, queued, state } = await setup();
  provider({ message: "Je centre le texte.", commands: [] });
  const context = JSON.stringify({
    ...JSON.parse(sendArgs.context),
    layers: [{ id: "titre", name: "Titre", kind: "text", locked: false, text: "Voyage" }],
  });
  const note = {
    pageId: "p1", label: "Page 1 · Titre", text: "Centre le texte.",
    studio: { layerId: "titre", point: { x: 200, y: 280 } },
  };
  const annotations = [
    note, { ...note, studio: { point: { x: 320, y: 500 } }, text: "Ajoute une étoile." },
    { pageId: "p1", studio: { ui: true }, label: "Atelier · Aperçu", text: "Comment prévisualiser ?" },
    { pageId: "p1", studio: {}, label: "Page 1", text: "Utilise un fond jaune." },
  ];
  for (const invalid of [
    note, { ...note, pageId: "absente" }, { ...note, commandIndex: 0 }, { ...note, sectionId: "c1" },
    { ...note, studio: { layerId: "absent" } }, { ...note, studio: { point: { x: 0, y: 1401 } } },
    { ...note, studio: { point: { x: -1, y: 5 } } }, { ...note, text: " " },
  ]) {
    await expect(alice.mutation(agent.turns.send, { ...sendArgs, context, text: "", annotations: [note, invalid] }))
      .rejects.toThrow("annotation");
  }
  await alice.mutation(agent.turns.send, { ...sendArgs, context, text: "", annotations });
  await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn).toMatchObject({ annotations, text: "Tiens compte de mes annotations dans l’atelier." });
  expect(turn.revisionOf).toBeUndefined();
  expect(await lastChat()).toMatchObject({ annotations, readProject: { active: "p1" } });
});

test("une note d’atelier ne peut pas remplacer seule un aperçu ou se faire passer pour une note de découpage", async () => {
  const { alice, id, followup } = await illustratedPreview();
  const note = { pageId: "p1", studio: {}, label: "Page 1", text: "Modifie la marge." };
  const revision = { ...followup, revisionOf: id };
  await expect(alice.mutation(agent.turns.send, { ...revision, annotations: [note] })).rejects.toThrow("Terminez");
  await expect(alice.mutation(agent.turns.send, {
    ...revision, annotations: [...revision.annotations, { ...note, sourceTurnId: id }],
  })).rejects.toThrow("annotation");
  await alice.mutation(agent.turns.send, { ...revision, annotations: [...revision.annotations, note] });
});
