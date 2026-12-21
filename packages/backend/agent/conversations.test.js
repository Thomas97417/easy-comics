import { afterEach, expect, spyOn, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { rateLimiter } from "../convex/rateLimits";
import { defaultOptions } from "./commands";
import { agent, draftKey, messageArgs, provider, routerStream, routerText, restoreMocks, sendArgs, setup } from "./fixtures";

afterEach(restoreMocks);

test("les résumés distinguent les fournisseurs de chaque conversation et de chaque usage", async () => {
  const { alice } = await setup();
  const second = { draftKey, conversationKey: crypto.randomUUID() };
  await alice.mutation(agent.studio.createConversation, second);
  await alice.mutation(agent.studio.configure, { draftKey, settings: { ...defaultOptions, imageModel: "trame/seedream" } });
  await alice.mutation(agent.studio.configure, { ...second, settings: { ...defaultOptions, chatModel: "trame/flash-lite" } });
  const list = await alice.query(agent.studio.conversations, { draftKey });
  expect(list.map(({ providers }) => providers)).toEqual([
    { chat: "openrouter", images: "trame" },
    { chat: "trame", images: "openrouter" },
  ]);
});

test("un premier envoi refusé ne laisse aucun fil et les réglages du brouillon accompagnent le nouvel essai", async () => {
  const { t, alice, queued } = await setup();
  const scope = { draftKey, conversationKey: crypto.randomUUID() };
  const initialSettings = { ...defaultOptions, director: true, includeMemory: false };
  const request = { ...sendArgs, ...scope, initialSettings };
  const threads = () => t.run((ctx) => ctx.db.query("agentThreads").collect());
  await expect(alice.mutation(agent.turns.send, { ...request, conversationKey: "invalide" })).rejects.toThrow("Conversation invalide");
  await expect(alice.mutation(agent.turns.send, { ...request, text: " " })).rejects.toThrow("demande");
  expect(await threads()).toEqual([]);
  expect(queued).toHaveLength(0);

  const id = await alice.mutation(agent.turns.send, request);
  expect(await threads()).toMatchObject([{ ...scope, pageId: null, settings: initialSettings, active: id }]);
  expect((await t.run((ctx) => ctx.db.get(id))).settings).toEqual(initialSettings);
  await expect(alice.mutation(agent.turns.send, {
    ...request, requestId: crypto.randomUUID(), initialSettings: defaultOptions,
  })).rejects.toThrow("existe déjà");
  expect((await alice.query(agent.studio.get, scope)).settings).toEqual(initialSettings);
  expect(queued).toHaveLength(1);
});

test("la dernière conversation sélectionnée est propre au compte et à la BD, même sans message", async () => {
  const { alice, bob, queued } = await setup();
  const second = { draftKey, conversationKey: crypto.randomUUID() };
  const third = { draftKey, conversationKey: crypto.randomUUID() };
  const other = { draftKey: crypto.randomUUID(), conversationKey: crypto.randomUUID() };
  async function selected(user, key = draftKey) {
    const list = await user.query(agent.studio.conversations, { draftKey: key });
    return list.filter((item) => item.lastSelected).map((item) => item.conversationKey);
  }

  for (const conversation of [second, third, other]) {
    await alice.mutation(agent.studio.createConversation, conversation);
  }
  await bob.mutation(agent.studio.createConversation, second);
  expect(await selected(alice)).toEqual([undefined]);
  await alice.mutation(agent.studio.selectConversation, second);
  await alice.mutation(agent.studio.selectConversation, other);
  expect(await selected(alice)).toEqual([second.conversationKey]);
  expect(await selected(bob)).toEqual([undefined]);

  await alice.mutation(agent.studio.selectConversation, third);
  await alice.mutation(agent.studio.selectConversation, third);
  await expect(bob.mutation(agent.studio.selectConversation, third)).rejects.toThrow("introuvable");
  await expect(alice.mutation(agent.studio.selectConversation, { ...other, draftKey })).rejects.toThrow("introuvable");
  expect(await selected(alice)).toEqual([third.conversationKey]);

  await alice.mutation(agent.studio.selectConversation, { draftKey });
  expect(await selected(alice)).toEqual([undefined]);
  expect(await selected(alice, other.draftKey)).toEqual([other.conversationKey]);
  expect(queued).toHaveLength(0);
});

test("l’agent limite les nouveaux appels sur tous les brouillons sans bloquer une demande déjà reçue", async () => {
  const { t, alice, queued, state } = await setup();
  const calls = provider();
  await t.run((ctx) => rateLimiter.limit(ctx, "agentRequest", {
    key: "alice", count: rateLimiter.limits.agentRequest.capacity - 1,
  }));
  const id = await alice.mutation(agent.turns.send, sendArgs);
  expect(await alice.mutation(agent.turns.send, sendArgs)).toBe(id);
  await expect(alice.mutation(agent.turns.send, { ...sendArgs, draftKey: crypto.randomUUID() }))
    .rejects.toThrow("RateLimited");
  expect(queued).toHaveLength(1);
  await queued.shift()();
  await expect(alice.mutation(agent.turns.approve, { id, changes: [] })).rejects.toThrow("RateLimited");
  expect((await state()).turns[0].status).toBe("approval");
  expect(queued).toHaveLength(0);
  expect(calls).toHaveLength(0);
});

test("deux conversations traitent leurs demandes et conservent leurs historiques indépendamment", async () => {
  const { alice, bob, t, queued } = await setup();
  const second = { draftKey, conversationKey: crypto.randomUUID() };
  const replies = new Map();
  const requests = new Map();
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const body = await new Request(input, init).json();
    const { request, history } = JSON.parse(routerText(body.messages[1]));
    requests.set(request, history);
    await replies.get(request);
    return routerStream({ content: JSON.stringify({ message: "Voici la réponse.", commands: [] }) });
  });
  await alice.mutation(agent.studio.createConversation, second);
  await alice.mutation(agent.studio.createConversation, second);
  await alice.mutation(agent.studio.configure, { ...second, settings: { ...defaultOptions, direct: true } });

  const mainTurn = await alice.mutation(agent.turns.send, sendArgs);
  const secondArgs = { ...sendArgs, ...second, text: "Préparer les dialogues" };
  const secondTurn = await alice.mutation(agent.turns.send, secondArgs);
  expect(secondTurn).not.toBe(mainTurn);
  expect(await alice.mutation(agent.turns.send, secondArgs)).toBe(secondTurn);
  expect(queued).toHaveLength(2);
  expect(await alice.query(agent.studio.get, { draftKey })).toMatchObject({ active: mainTurn, settings: defaultOptions });
  expect(await alice.query(agent.studio.get, second)).toMatchObject({ active: secondTurn, settings: { direct: true } });
  expect(await alice.query(agent.studio.conversations, { draftKey })).toMatchObject([
    { title: sendArgs.text, working: true },
    { conversationKey: second.conversationKey, title: secondArgs.text, working: true },
  ]);

  const pending = Promise.withResolvers();
  replies.set(sendArgs.text, pending.promise);
  const mainJob = queued.shift()();
  try {
    await queued.shift()();
    expect(await alice.query(agent.studio.get, { draftKey })).toMatchObject({ active: mainTurn });
    expect((await alice.query(agent.studio.get, second)).active).toBeUndefined();
  } finally {
    pending.resolve();
    await mainJob;
  }
  expect(requests.get(sendArgs.text)).toEqual([]);
  expect(requests.get(secondArgs.text)).toEqual([]);

  const followup = { ...secondArgs, requestId: crypto.randomUUID(), text: "Raccourcir la dernière réplique" };
  await alice.mutation(agent.turns.send, followup);
  await queued.shift()();
  expect(requests.get(followup.text)).toMatchObject([{ request: secondArgs.text, result: "answered" }]);
  expect((await alice.query(agent.studio.messages, { ...messageArgs, ...second })).page.map(({ text }) => text))
    .toEqual([followup.text, secondArgs.text]);
  expect((await alice.query(agent.studio.messages, messageArgs)).page.map(({ _id }) => _id)).toEqual([mainTurn]);
  expect((await bob.query(agent.studio.messages, { ...messageArgs, ...second })).page).toEqual([]);
  await expect(bob.mutation(agent.studio.configure, { ...second, settings: defaultOptions })).rejects.toThrow("introuvable");
  await expect(alice.mutation(agent.turns.send, { ...secondArgs, draftKey: crypto.randomUUID() })).rejects.toThrow("introuvable");
  expect((await t.run((ctx) => ctx.db.get(mainTurn))).conversationKey).toBeUndefined();
});

test("une ancienne confirmation de lecture préserve le résultat d’une nouvelle étape", async () => {
  const { alice, bob, t, queued } = await setup();
  const conversation = { draftKey, conversationKey: crypto.randomUUID() };
  await alice.mutation(agent.studio.createConversation, conversation);
  const list = async () => (await alice.query(agent.studio.conversations, { draftKey }))[1];
  const page = { id: "suite", name: "La suite", width: 900, height: 1200 };
  const bounds = { x: 0, y: 0, width: 200, height: 300 };
  const target = { id: "image-p1", kind: "panel", name: "Quai", locked: false, bounds };
  provider({ message: "Voici le découpage.", commands: [
    { tool: "createPage", pageId: page.id, name: page.name, width: page.width, height: page.height },
    ...["p1", page.id].map((pageId) => ({
      tool: "generateImage", pageId, id: `image-${pageId}`, prompt: "Un quai",
      bounds,
    })),
  ] });
  const id = await alice.mutation(agent.turns.send, {
    ...sendArgs,
    ...conversation,
    context: JSON.stringify({ ...JSON.parse(sendArgs.context), layers: [target], selection: [target.id] }),
  });
  await queued.shift()();
  const approval = (await list()).completion;
  expect(approval).toMatchObject({ status: "approval", unread: true });
  expect((await list()).pendingStatus).toBe("approval");
  expect((await list()).proposal).toBeUndefined();

  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await queued.shift()();
  expect(await list()).toMatchObject({ working: true, completion: approval });
  expect((await list()).pendingStatus).toBeUndefined();
  await queued.shift()();
  const ready = (await list()).completion;
  expect(ready).toMatchObject({ status: "ready", unread: true });
  expect(ready.id).not.toBe(approval.id);
  const proposal = (await list()).proposal;
  expect(proposal).toMatchObject({ id, pageIds: ["p1"], newPages: [page], modifiedLayers: { pageId: "p1", ids: [target.id] } });
  expect((await bob.query(agent.studio.conversations, { draftKey })).every(({ proposal }) => !proposal)).toBe(true);
  await alice.mutation(agent.studio.markCompletionRead, { ...conversation, completionId: approval.id });
  await bob.mutation(agent.studio.markCompletionRead, { ...conversation, completionId: ready.id });
  await t.mutation(internal.agent.steps.fail, { id, step: 0, error: "Délai dépassé" });
  expect((await list()).completion).toEqual(ready);
  await alice.mutation(agent.studio.markCompletionRead, { ...conversation, completionId: ready.id });
  expect((await list()).completion).toMatchObject({ id: ready.id, unread: false });
  expect((await list()).pendingStatus).toBe("ready");
  expect((await list()).proposal).toEqual(proposal);
  await alice.mutation(agent.turns.finish, { id, applied: true });
  expect((await list()).proposal).toBeUndefined();
  expect((await list()).pendingStatus).toBeUndefined();
});
