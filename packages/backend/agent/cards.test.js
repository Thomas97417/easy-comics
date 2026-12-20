import { seedFile } from "../testing/objects";
import { afterEach, expect, test } from "bun:test";
import { defaultOptions } from "./commands";
import { agent, draftKey, provider, requestsTo, restoreMocks, sendArgs, setup } from "./fixtures";

afterEach(restoreMocks);

const character = { kind: "character", name: "Mina", description: "Casquette vermillon" };
const style = { kind: "style", name: "Aquarelle", description: "Palette indigo" };

test("les modifications des fiches sont partagées mais chaque conversation garde ses interrupteurs", async () => {
  const { t, alice, bob, state } = await setup();
  const id = await t.run((ctx) => ctx.db.insert("agentCards", { ownerId: "alice", draftKey, ...character }));
  await alice.mutation(agent.studio.saveCard, { draftKey, ...style });
  const first = await alice.mutation(agent.turns.send, sendArgs);
  expect(await t.run(async (ctx) => (await ctx.db.get(first)).cards)).toEqual([character, style]);
  await alice.mutation(agent.turns.finish, { id: first, applied: false });

  const disable = { id, draftKey, enabled: false };
  await expect(bob.mutation(agent.studio.setCardEnabled, disable)).rejects.toThrow("introuvable");
  await expect(alice.mutation(agent.studio.setCardEnabled, { ...disable, draftKey: crypto.randomUUID() }))
    .rejects.toThrow("introuvable");
  await alice.mutation(agent.studio.setCardEnabled, disable);
  await alice.mutation(agent.studio.saveCard, { id, draftKey, ...character, name: "Lina" });
  expect((await state()).turns[0].trace.cards[0]).toEqual({ name: "Mina", kind: "character" });
  const snapshot = { id: first, index: 0 };
  expect(await alice.query(agent.studio.traceCard, snapshot)).toEqual(character);
  expect(await bob.query(agent.studio.traceCard, snapshot)).toBeNull();
  const { cards } = await state();
  expect(cards[0]).toMatchObject({ name: "Lina", enabled: false });
  expect(cards[1]).toMatchObject({ ...style, enabled: true });
  const other = { draftKey, conversationKey: crypto.randomUUID() };
  await alice.mutation(agent.studio.createConversation, other);
  const otherCards = async () => (await alice.query(agent.studio.get, other)).cards;
  expect(await otherCards()).toMatchObject([{ name: "Lina", enabled: true }, { enabled: true }]);
  await alice.mutation(agent.studio.setCardEnabled, { ...other, id: cards[1]._id, enabled: false });
  expect((await state()).cards.map((card) => card.enabled)).toEqual([false, true]);
  expect((await otherCards()).map((card) => card.enabled)).toEqual([true, false]);
  await alice.mutation(agent.studio.setCardEnabled, { ...disable, id: cards[1]._id });
  const none = await alice.mutation(agent.turns.send, { ...sendArgs, requestId: crypto.randomUUID(), expectedCardIds: [] });
  expect(await t.run(async (ctx) => (await ctx.db.get(none)).cards)).toEqual([]);
  const selected = await alice.mutation(agent.turns.send, { ...sendArgs, ...other, requestId: crypto.randomUUID() });
  expect(await t.run(async (ctx) => (await ctx.db.get(selected)).cards)).toEqual([{ ...character, name: "Lina" }]);
  await alice.mutation(agent.studio.removeCard, { draftKey, id: cards[1]._id });
  await alice.mutation(agent.studio.saveCard, { draftKey, ...style });
  expect((await state()).cards.map((card) => card.enabled)).toEqual([false, true]);
  expect((await otherCards()).map((card) => card.enabled)).toEqual([true, true]);
});

test("les choix du brouillon sont enregistrés avec le premier message et isolés des autres fils", async () => {
  const { t, alice, state } = await setup();
  await alice.mutation(agent.studio.saveCard, { draftKey, ...character });
  await alice.mutation(agent.studio.saveCard, { draftKey, ...style });
  const { cards: [mina, paint] } = await state();
  const foreign = await t.run((ctx) => ctx.db.insert("agentCards", { ownerId: "bob", draftKey, ...style }));
  const scope = { draftKey, conversationKey: crypto.randomUUID() };
  const first = { ...sendArgs, ...scope, initialSettings: defaultOptions };
  for (const invalid of [[foreign], [mina._id, mina._id]]) {
    await expect(alice.mutation(agent.turns.send, { ...first, initialDisabledCardIds: invalid })).rejects.toThrow("invalide");
  }
  await expect(alice.mutation(agent.turns.send, { ...first, initialDisabledCardIds: [mina._id], text: "" }))
    .rejects.toThrow("demande");
  await expect(alice.mutation(agent.turns.send, { ...first, expectedCardIds: [] }))
    .rejects.toThrow("fiches actives");
  expect(await t.run((ctx) => ctx.db.query("agentThreads").collect())).toEqual([]);
  const id = await alice.mutation(agent.turns.send, {
    ...first, initialDisabledCardIds: [mina._id], expectedCardIds: [paint._id],
  });
  expect(await t.run(async (ctx) => (await ctx.db.get(id)).cards)).toEqual([style]);
  await alice.mutation(agent.studio.configure, { ...scope, settings: { ...defaultOptions, includeMemory: false } });
  expect((await alice.query(agent.studio.get, scope)).cards.map((card) => card.enabled)).toEqual([false, true]);
  expect((await state()).cards.map((card) => card.enabled)).toEqual([true, true]);
  const next = await alice.mutation(agent.turns.send, { ...first, conversationKey: crypto.randomUUID() });
  expect(await t.run(async (ctx) => (await ctx.db.get(next)).cards)).toEqual([character, style]);
});

test("les anciens fils héritent des anciennes exclusions, les nouveaux démarrent avec toutes les fiches", async () => {
  const { t, alice, state } = await setup();
  const scope = { ownerId: "alice", draftKey };
  const legacy = { draftKey, conversationKey: crypto.randomUUID() };
  const id = await t.run(async (ctx) => {
    await ctx.db.insert("agentThreads", { ...scope, settings: defaultOptions });
    await ctx.db.insert("agentThreads", { ...scope, ...legacy, settings: defaultOptions });
    return ctx.db.insert("agentCards", { ...scope, ...character, enabled: false });
  });
  const fresh = { draftKey, conversationKey: crypto.randomUUID() };
  const enabled = async (args) => (await alice.query(agent.studio.get, args)).cards[0].enabled;
  expect(await enabled(legacy)).toBe(false);
  expect(await enabled(fresh)).toBe(true);
  await alice.mutation(agent.studio.createConversation, fresh);
  expect(await enabled(fresh)).toBe(true);
  await alice.mutation(agent.studio.setCardEnabled, { ...legacy, id, enabled: true });
  expect(await enabled(legacy)).toBe(true);
  expect((await state()).cards[0].enabled).toBe(false);
});

test("seuls le texte et l’image des fiches actives à l’envoi atteignent le chat et l’illustration, même sans mémoire", async () => {
  const { t, alice, queued, state } = await setup();
  await alice.mutation(agent.studio.configure, { draftKey, settings: { ...defaultOptions, includeMemory: false } });
  for (const card of [character, style]) {
    const image = await t.run(async (ctx) => ctx.db.insert("agentFiles", {
      draftKey, ownerId: "alice", storage: await seedFile(ctx, new Blob([card.name], { type: "image/jpeg" })),
    }));
    await alice.mutation(agent.studio.saveCard, { draftKey, ...card, image });
  }
  const { cards: [mina, paint] } = await state();
  const toggle = (card, enabled) => alice.mutation(agent.studio.setCardEnabled, { draftKey, id: card._id, enabled });
  await toggle(mina, false);
  await expect(alice.mutation(agent.turns.send, { ...sendArgs, expectedCardIds: [] })).rejects.toThrow("fiches actives");
  provider({
    message: "Un quai.",
    commands: [{ tool: "generateImage", pageId: "p1", id: "scene", prompt: "Un quai",
      bounds: { x: 0, y: 0, width: 900, height: 600 } }],
  });
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, expectedCardIds: [paint._id] });
  await queued.shift()();
  // Changing the next message's references must not change a pending drawing.
  await toggle(mina, true);
  await toggle(paint, false);
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await queued.shift()();
  const [chat] = await requestsTo("/chat/completions");
  const [drawing] = await requestsTo("/images");
  const image = "data:image/jpeg;base64," + Buffer.from(style.name).toString("base64");
  const pictures = chat.messages[1].content.filter((part) => part.type === "image_url");
  expect(pictures.map((part) => part.image_url.url)).toEqual([image]);
  expect(drawing.input_references.map((part) => part.image_url.url)).toEqual([image]);
  for (const request of [chat.messages[1].content, drawing.prompt]) {
    const text = JSON.stringify(request);
    expect(text).toContain(style.name);
    expect(text).toContain(style.description);
    expect(text).not.toContain(character.name);
    expect(text).not.toContain(character.description);
  }
  await alice.mutation(agent.turns.finish, { id, applied: true });
  const next = await alice.mutation(agent.turns.send, { ...sendArgs, requestId: crypto.randomUUID() });
  expect(await t.run(async (ctx) => (await ctx.db.get(next)).cards)).toEqual([{ ...character, image: mina.image }]);
});
