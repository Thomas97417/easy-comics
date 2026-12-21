import { seedFile, signedObject } from "../testing/objects";
import { afterEach, expect, spyOn, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { seal, unseal } from "../convex/agent/vault";
import { defaultOptions } from "./commands";
import { agent, draftKey, messageArgs, sendArgs, restoreMocks, routerText, setup, provider, requestsTo } from "./fixtures";

afterEach(restoreMocks);

test("reprend la modification d’une bulle après un refus du fournisseur", async () => {
  const { alice, state, queued } = await setup();
  const rejected = spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({ error: { code: 400 } }, { status: 400 }),
  );
  const context = {
    ...JSON.parse(sendArgs.context),
    selection: ["bulle"],
    layers: [{ id: "bulle", name: "Dialogue", kind: "bubble", locked: false }],
  };
  const id = await alice.mutation(agent.turns.send, {
    ...sendArgs,
    context: JSON.stringify(context),
    text: "Transforme la bulle sélectionnée en bulle de pensée et déplace-la.",
  });
  await queued.shift()();
  expect((await state()).turns[0]).toMatchObject({
    status: "failed",
    error: expect.stringContaining("400"),
  });
  rejected.mockRestore();

  const plan = {
    message: "La bulle de pensée exprime la peur du personnage.",
    commands: [
      {
        tool: "updateLayer",
        pageId: "p1",
        id: "bulle",
        patch: { preset: "thought", text: "Pourvu qu’il ne me voie pas…", x: 220, y: 180 },
      },
    ],
  };
  const drawings = provider(plan);
  await alice.mutation(agent.turns.resume, { id });
  await queued.shift()();
  const turn = (await state()).turns[0];
  expect(turn).toMatchObject({ status: "ready", outputs: [], spent: 0.01 });
  expect(JSON.parse(turn.plan)).toEqual(plan);
  expect(drawings).toEqual([]);
});

test("découpage obligatoire en mode direct, double soumission et reprise après crédits insuffisants", async () => {
  const { alice, state, queued, timeouts } = await setup();
  const calls = provider(undefined, 2);
  await alice.mutation(agent.studio.configure, { draftKey, settings: { ...defaultOptions, direct: true } });
  const id = await alice.mutation(agent.turns.send, sendArgs);
  expect(await alice.mutation(agent.turns.send, sendArgs)).toBe(id);
  expect(queued.length).toBe(1);
  await queued.shift()();
  const planned = (await state()).turns[0];
  expect(planned).toMatchObject({ status: "approval", imagePrice: 0.04 });
  expect(planned.costs).toEqual({ chat: { amount: 0.01, known: true }, images: [] });
  expect(calls).toHaveLength(0);
  await alice.mutation(agent.turns.approve, { id, changes: [{ index: 1, value: "Un train" }] });
  await expect(alice.mutation(agent.turns.approve, { id, changes: [] })).rejects.toThrow("validé");
  await queued.shift()();
  await queued.shift()();
  const partial = (await state()).turns[0];
  expect(partial.status).toBe("failed");
  expect(partial.error).toContain("Crédits");
  expect(partial.outputs).toHaveLength(1);
  expect(partial.costs.images).toEqual([{ amount: 0.04, known: true }, { amount: 0, known: false }]);
  expect(partial.operations).toMatchObject([
    { tool: "illustration", image: 1, status: "done", durationMs: expect.any(Number) },
    { tool: "illustration", image: 2, status: "interrupted" },
  ]);
  await alice.mutation(agent.turns.resume, { id });
  await queued.shift()();
  for (const timeout of timeouts) await timeout();
  const complete = (await state()).turns[0];
  expect(complete.status).toBe("ready");
  expect(complete.spent).toBeCloseTo(0.09);
  expect(complete.costs).toEqual({
    chat: planned.costs.chat, images: [{ amount: 0.04, known: true }, { amount: 0.04, known: false }],
  });
  expect(complete.costKnown).toBe(false);
  expect(complete.outputs[0]).toBe(partial.outputs[0]);
  expect(complete.outputs).toHaveLength(2);
  expect(complete.operations).toMatchObject([
    partial.operations[0],
    { tool: "illustration", image: 2, status: "done", durationMs: expect.any(Number), cost: { amount: 0.04, known: true } },
  ]);
  expect(complete.retries).toEqual([0, 0, 1]);
  const { page } = await alice.query(agent.studio.attempts, { id, image: 2, paginationOpts: { cursor: null, numItems: 5 } });
  expect(page).toMatchObject([{ number: 1, operations: [partial.operations[1]] }]);
  expect(page[0].operations[0].cost).toEqual({ amount: 0, known: false });
  expect(calls.map((s) => s.split("\n").at(-1))).toEqual(["Un train", "Un quai", "Un quai"]);
  await alice.mutation(agent.turns.finish, { id, applied: true });
  expect((await state()).active).toBeUndefined();
});

test("les liens du canevas ne conservent que les cases appliquées, après les exclusions", async () => {
  const { alice, state, queued } = await setup();
  provider();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await queued.shift()();
  await queued.shift()();
  const finish = layers => alice.mutation(agent.turns.finish, {
    id, applied: true, excluded: ["frame:b"], links: { pages: [], layers },
  });
  const layer = { alias: "a", id: crypto.randomUUID() };
  await expect(finish([{ ...layer, alias: "b" }])).rejects.toThrow("Lien de canevas");
  await expect(finish([{ ...layer, id: "invalide" }])).rejects.toThrow("Lien de canevas");
  await expect(finish([layer, layer])).rejects.toThrow("Lien de canevas");
  await finish([layer]);
  expect((await state()).turns[0].trace.links).toEqual({ pages: [], layers: [layer] });
});

test("une image facturée mais illisible est comptée une seule fois avant reprise", async () => {
  const { alice, state, queued } = await setup();
  provider();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  globalThis.fetch.mockResolvedValueOnce(Response.json({ status: "completed", urls: [], usage: { cost: 0.04 } }));
  await queued.shift()();
  const failed = (await state()).turns[0];
  expect(failed).toMatchObject({ status: "failed", costKnown: true, outputs: [] });
  expect((await alice.query(agent.keys.connection, {})).balanceRevision).toBe(2);
  expect(failed.spent).toBeCloseTo(0.05);
  expect(failed.costs.images).toEqual([{ amount: 0.04, known: true }]);
  await alice.mutation(agent.turns.resume, { id });
  while (queued.length) await queued.shift()();
  const ready = (await state()).turns[0];
  expect(ready.spent).toBeCloseTo(0.13);
  expect(ready.costs).toEqual({
    chat: { amount: 0.01, known: true }, images: [{ amount: 0.08, known: true }, { amount: 0.04, known: true }],
  });
  await alice.mutation(agent.turns.finish, { id, applied: true });
  expect((await state()).turns[0].costs).toEqual(ready.costs);
  const { page } = await alice.query(agent.studio.attempts, { id, image: 1, paginationOpts: { cursor: null, numItems: 5 } });
  expect(page[0].operations[0].cost).toEqual({ amount: 0.04, known: true });
  expect(ready.operations[0].cost).toEqual({ amount: 0.04, known: true });
});

test("l’expiration et l’arrêt ignorent les réponses tardives sans appel supplémentaire", async () => {
  const { alice, state, queued, timeouts } = await setup();
  const calls = provider();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await timeouts.shift()();
  expect((await state()).turns[0].status).toBe("failed");
  await alice.mutation(agent.turns.resume, { id });
  await queued.shift()();
  await queued.shift()();
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await alice.mutation(agent.turns.finish, { id, applied: false });
  await queued.shift()();
  expect(calls).toHaveLength(0);
  expect((await state()).turns[0].status).toBe("dismissed");
});

test("cloisonnement des brouillons, fiches, pièces jointes, actions et clés", async () => {
  const { t, alice, bob } = await setup();
  const file = await t.run(async (ctx) =>
    ctx.db.insert("agentFiles", {
      draftKey,
      ownerId: "alice",
      storage: await seedFile(ctx, new Blob(["x"])),
    }),
  );
  const card = { draftKey, name: "Aya", kind: "character", description: "Pilote", image: file };
  await alice.mutation(agent.studio.saveCard, card);
  await expect(bob.mutation(agent.studio.saveCard, card)).rejects.toThrow("introuvable");
  await expect(
    alice.mutation(agent.studio.saveCard, { ...card, draftKey: crypto.randomUUID() }),
  ).rejects.toThrow("introuvable");
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await expect(bob.mutation(agent.turns.finish, { id, applied: false })).rejects.toThrow("introuvable");
  expect(await t.query(internal.agent.files.lookup, { draftKey, ownerId: "bob", fileId: file })).toBeNull();
  expect(await bob.query(agent.studio.get, { draftKey })).toMatchObject({ cards: [] });
  expect((await bob.query(agent.studio.messages, messageArgs)).page).toEqual([]);
  expect(await alice.query(agent.keys.connection, {})).toEqual({ connected: true });
  expect(await bob.query(agent.keys.connection, {})).toEqual({ connected: false });
  await expect(t.query(agent.studio.get, { draftKey })).rejects.toThrow("Connectez");
});

test("réviser un découpage ne lance pas ses illustrations et invalide l’ancienne validation", async () => {
  const { alice, t, state, queued, timeouts } = await setup();
  const calls = provider();
  const upload = async () =>
    t.mutation(internal.agent.files.store, {
      ownerId: "alice",
      draftKey,
      storage: await t.run((ctx) => seedFile(ctx, new Blob(["source"], { type: "image/jpeg" }))),
    });
  const attachment = await upload();
  const orphan = await upload();
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, attachments: [attachment] });
  await timeouts.shift()();
  await timeouts.shift()();
  expect(await t.run((ctx) => ctx.db.get(orphan))).toBeNull();
  expect(await t.run((ctx) => ctx.db.get(attachment))).toBeTruthy();
  await queued.shift()();
  const request = { ...sendArgs, requestId: crypto.randomUUID(), revisionOf: id, text: "Change le cadrage" };
  const revised = await alice.mutation(agent.turns.send, request);
  await queued.shift()();
  await expect(alice.mutation(agent.turns.approve, { id, changes: [] })).rejects.toThrow("terminée");
  expect(calls).toHaveLength(0);
  expect((await state()).active).toBe(revised);
  expect((await state()).turns[1].attachments).toEqual([attachment]);
});

test("les annotations révisent le plan retouché en une demande sans lancer les illustrations", async () => {
  const { alice, state, queued } = await setup();
  const images = provider();
  const annotations = [
    { pageId: "p1", label: "Page 1", text: "Passe au crépuscule." },
    { pageId: "p1", sectionId: "a", label: "Page 1 · Case 1", text: "Élargis cette case." },
    { pageId: "p1", commandIndex: 2, label: "Page 1 · Case 2 · Illustration 1", text: "Ajoute une horloge." },
  ];
  const request = { ...sendArgs, requestId: crypto.randomUUID(), annotations, text: "" };
  await expect(alice.mutation(agent.turns.send, request)).rejects.toThrow("Aucun découpage");
  const revisionOf = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  const revised = { ...request, revisionOf, changes: [{ index: 1, value: "Un quai désert" }] };
  for (const invalid of [
    { ...annotations[0], pageId: "p2" }, { ...annotations[1], sectionId: "x" },
    { ...annotations[2], commandIndex: 3 }, { ...annotations[2], text: " " }, annotations[1],
  ]) {
    await expect(alice.mutation(agent.turns.send, {
      ...revised, annotations: [...annotations, invalid],
    })).rejects.toThrow("annotation");
  }
  await expect(alice.mutation(agent.turns.send, { ...revised, text: "x".repeat(6000) })).rejects.toThrow("6 000");
  expect((await state()).turns[0].status).toBe("approval");
  expect(queued).toHaveLength(0);
  await alice.mutation(agent.turns.send, revised);
  await queued.shift()();
  const turn = (await state()).turns[1];
  expect(turn).toMatchObject({ status: "approval", annotations, outputs: [] });
  const chats = globalThis.fetch.mock.calls
    .map(([input, init]) => new Request(input instanceof Request ? input.clone() : input, init))
    .filter((request) => request.url.endsWith("/chat/completions"));
  expect(chats).toHaveLength(2);
  const { messages } = await chats.at(-1).json();
  expect(routerText(messages[0])).toContain("commandIndex");
  const input = JSON.parse(routerText(messages[1]));
  expect(input).toMatchObject({ request: turn.text, annotations });
  expect(JSON.parse(input.history.at(-1).response).commands[1].prompt).toBe("Un quai désert");
  expect(images).toHaveLength(0);
});

test("une page jointe reste nommée dans le scénario et la génération après révision", async () => {
  const { t, alice, queued, state } = await setup();
  const image = expect.stringMatching(/^https:/);
  const storePage = (ownerId) => t.run(async (ctx) =>
    ctx.db.insert("agentFiles", {
      draftKey,
      ownerId,
      storage: await seedFile(ctx, new Blob(["planche"], { type: "image/jpeg" })),
    }),
  );
  const file = await storePage("alice");
  const foreign = await storePage("bob");
  await expect(alice.mutation(agent.turns.send, {
    ...sendArgs,
    attachments: [foreign],
    referencePages: [{ file: foreign, name: "Page 1" }],
  })).rejects.toThrow("introuvable");

  const draws = provider({
    message: "La suite dans une nouvelle planche.",
    commands: [
      { tool: "createPage", pageId: "p2", name: "Page 2", width: 1000, height: 1400 },
      {
        tool: "generateImage", pageId: "p2", id: "case1", prompt: "Aya inspecte le quai.",
        bounds: { x: 45, y: 45, width: 910, height: 400 },
      },
    ],
  });
  const referencePages = [{ file, name: "Page 1" }];
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, attachments: [file], referencePages });
  await queued.shift()();
  const revised = await alice.mutation(agent.turns.send, {
    ...sendArgs, requestId: crypto.randomUUID(), revisionOf: id, text: "Reprends la suite de la page 1.",
  });
  await queued.shift()();
  expect((await state()).turns[1]).toMatchObject({ status: "approval", attachments: [file], referencePages });
  expect(draws).toHaveLength(0);

  const plans = await requestsTo("/chat/completions");
  expect(plans).toHaveLength(2);
  for (const plan of plans) {
    expect(await (await signedObject(plan.messages[1].content.at(-1).image_url.url)).text()).toBe("planche");
    expect(plan.messages[1].content.slice(-2)).toMatchObject([
      { type: "text", text: "Page de référence · Page 1" },
      { type: "image_url", image_url: { url: image } },
    ]);
  }
  globalThis.fetch.mockResolvedValueOnce(Response.json({ error: { code: 400 } }, { status: 400 }));
  await alice.mutation(agent.turns.approve, { id: revised, changes: [] });
  await queued.shift()();
  expect((await state()).turns[1]).toMatchObject({ status: "failed", outputs: [], spent: 0.01 });
  expect((await state()).turns[1].retryPages).toBeUndefined();

  await alice.mutation(agent.turns.resume, { id: revised });
  await queued.shift()();
  const imageRequests = await requestsTo("/images/jobs");
  expect(imageRequests).toHaveLength(2);
  expect(await (await signedObject(imageRequests[1].input_references[0].image_url.url)).text()).toBe("planche");
  expect(imageRequests[1]).toMatchObject({
    model: "bytedance-seed/seedream-5-0-flash",
    response_format: "url",
    resolution: "2K",
    aspect_ratio: "21:9",
    input_references: [{ type: "image_url", image_url: { url: image } }],
  });
  expect(await requestsTo("/chat/completions")).toHaveLength(2);
  expect(draws[0]).toContain("Page de référence · Page 1");
  expect((await state()).turns[1].status).toBe("ready");
});

test("les images sources et fiches sont reprises pour la seule retouche confirmée", async () => {
  const { t, alice, queued, state } = await setup();
  const file = await t.run(async (ctx) =>
    ctx.db.insert("agentFiles", {
      draftKey,
      ownerId: "alice",
      storage: await seedFile(ctx, new Blob(["source"], { type: "image/jpeg" })),
    }),
  );
  await alice.mutation(agent.studio.saveCard, {
    draftKey,
    name: "Aya",
    kind: "character",
    description: "Pilote",
    image: file,
  });
  const calls = provider({
    message: "Retouche",
    commands: [{ tool: "editImage", pageId: "p1", id: "portrait", prompt: "Profil" }],
  });
  const context = {
    ...JSON.parse(sendArgs.context),
    selection: ["portrait"],
    layers: [
      {
        id: "portrait",
        name: "Dessin",
        kind: "image",
        locked: false,
        bounds: { x: 5, y: 5, width: 900, height: 900 },
      },
    ],
  };
  const id = await alice.mutation(agent.turns.send, {
    ...sendArgs,
    context: JSON.stringify(context),
    sources: [{ layerId: "portrait", file }],
  });
  await queued.shift()();
  expect(calls).toHaveLength(0);
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await queued.shift()();
  expect(calls).toHaveLength(1);
  expect(calls[0]).toContain("Référence 1 : Calque portrait");
  expect(calls[0]).toContain("Référence 2 : Aya");
  await alice.mutation(agent.turns.finish, { id, applied: true });
  const [applied] = (await state()).turns;
  const output = applied.outputs[0];
  expect(applied.storyboardSource).toMatchObject({
    ...context.pages[0],
    layers: [{ id: "portrait", bounds: context.layers[0].bounds }],
  });
  await alice.mutation(agent.turns.send, {
    ...sendArgs, requestId: crypto.randomUUID(), text: "",
    annotations: [{
      sourceTurnId: id, pageId: "p1", sectionId: "portrait", label: "Page 1 · Case 1", text: "Resserre le cadrage.",
    }],
  });
  expect(calls).toHaveLength(1);
  expect(
    await t.query(internal.agent.files.lookup, { draftKey, ownerId: "alice", fileId: output }),
  ).toBeTruthy();
  await t.mutation(internal.agent.keys.removeUser, { ownerId: "alice" });
  expect(
    await t.query(internal.agent.files.lookup, { draftKey, ownerId: "alice", fileId: output }),
  ).toBeNull();
  expect((await state()).turns).toEqual([]);
});

test("échange OAuth chiffré côté serveur et code non réutilisable", async () => {
  const { alice, t } = await setup();
  await t.mutation(internal.agent.keys.start, {
    ownerId: "alice",
    verifier: seal("alice", "pkce-test"),
    state: "state",
  });
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
    expect(url).toBe("https://openrouter.ai/api/v1/auth/keys");
    expect(JSON.parse(options.body)).toEqual({
      code: "demo",
      code_verifier: "pkce-test",
      code_challenge_method: "S256",
    });
    return Response.json({ key: "secret-test" });
  });
  const callback = { state: "state", code: "demo" };
  await alice.action(agent.oauth.finish, callback);
  await expect(alice.action(agent.oauth.finish, callback)).rejects.toThrow("déjà utilisée");
  expect(fetch).toHaveBeenCalledTimes(1);
  const connection = await alice.query(agent.keys.connection, {});
  expect(connection.connected).toBe(true);
  expect(Object.keys(connection).sort()).toEqual(["connected", "keyHash"]);
  const record = await t.run((ctx) => ctx.db.query("agentKeys").unique());
  expect(unseal("alice", record.sealed)).toBe("secret-test");
});

test("clé chiffrée liée au compte, vérificateur OAuth à usage unique et révocation locale", async () => {
  const { alice, t } = await setup();
  const encrypted = seal("alice", "secret-test");
  expect(encrypted).not.toContain("secret-test");
  expect(unseal("alice", encrypted)).toBe("secret-test");
  expect(() => unseal("bob", encrypted)).toThrow();
  await t.mutation(internal.agent.keys.start, { ownerId: "alice", verifier: "verifier", state: "abc" });
  await expect(t.mutation(internal.agent.keys.consume, { ownerId: "alice", state: "bad" })).rejects.toThrow();
  await t.mutation(internal.agent.keys.consume, { ownerId: "alice", state: "abc" });
  await expect(t.mutation(internal.agent.keys.consume, { ownerId: "alice", state: "abc" })).rejects.toThrow();
  await alice.mutation(agent.keys.disconnect, {});
  await expect(alice.mutation(agent.turns.send, sendArgs)).rejects.toThrow("OpenRouter");
});
