import { afterEach, expect, spyOn, test } from "bun:test";
import { agent, draftKey, restoreMocks, routerPlanSchema, routerStream, sendArgs, setup } from "./fixtures";
import { maxConversationTitle } from "./models";

afterEach(restoreMocks);

function answer(title, onRequest) {
  const requests = [];
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const body = await new Request(input, init).json();
    requests.push(routerPlanSchema(body));
    await onRequest?.();
    return routerStream({ content: JSON.stringify({ message: "En route.", commands: [], conversationTitle: title }) });
  });
  return requests;
}

test("un titre court accompagne la première réponse, sans appel dédié ni modification du plan", async () => {
  const { alice, queued, state } = await setup();
  const requests = answer("  La   fuite\npar les conduits ");
  await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  expect(requests).toHaveLength(1);
  expect(requests[0].required).toContain("conversationTitle");
  expect(JSON.parse((await state()).turns[0].plan)).toEqual({ message: "En route.", commands: [] });
  const title = "La fuite par les conduits";
  expect((await alice.query(agent.studio.recentCompletions, {})).items[0].title).toBe(title);
  const list = () => alice.query(agent.studio.conversations, { draftKey });
  const [first] = await list();
  expect(first).toMatchObject({ title, role: "general", pageId: "p1" });
  const context = JSON.parse(sendArgs.context);
  context.pages.push({ ...context.pages[0], id: "p2", name: "Suite" });
  context.active = "p2";
  await alice.mutation(agent.turns.send, {
    ...sendArgs, context: JSON.stringify(context), text: "Et après ?", requestId: crypto.randomUUID(),
  });
  await queued.shift()();
  expect(requests).toHaveLength(2);
  expect(requests[1].required).not.toContain("conversationTitle");
  const [next] = await list();
  expect(next).toMatchObject({ title, pageId: "p2" });
  expect(next.updatedAt).toBeGreaterThanOrEqual(first.updatedAt);
});

test("le premier envoi crée le fil pour tout le projet et la première réponse lui donne un titre", async () => {
  const { alice, queued, t } = await setup();
  const scope = { draftKey, conversationKey: crypto.randomUUID() };
  const requests = answer("La course sur les toits");
  const { settings } = await alice.query(agent.studio.get, scope);
  const thread = () => t.run((ctx) => ctx.db.query("agentThreads").unique());
  expect(await thread()).toBeNull();
  expect(queued).toHaveLength(0);

  const request = { ...sendArgs, ...scope, initialSettings: settings };
  const id = await alice.mutation(agent.turns.send, request);
  expect(await alice.mutation(agent.turns.send, request)).toBe(id);
  expect(queued).toHaveLength(1);
  expect(await thread()).toMatchObject({ active: id, title: request.text, pageId: null, settings: { role: "general" } });
  await queued.shift()();
  expect(requests).toHaveLength(1);
  expect(requests[0].required).toContain("conversationTitle");
  expect(await thread()).toMatchObject({ title: "La course sur les toits", pageId: null, settings: { role: "general" } });
});

test("un renommage en cours de génération prime sur le titre proposé", async () => {
  const { alice, queued } = await setup();
  const title = "Le quai";
  answer("Autre titre", () => alice.mutation(agent.studio.renameConversation, { draftKey, title }));
  await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  expect((await alice.query(agent.studio.recentCompletions, {})).items[0]).toMatchObject({ title, status: "answered" });
});

test("le titre, le classement projet et le rôle sont propres au compte et au brouillon", async () => {
  const { alice, bob, queued } = await setup();
  const scope = { draftKey, conversationKey: crypto.randomUUID() };
  await alice.mutation(agent.studio.createConversation, { ...scope, title: "  Iris  ", role: "writer", pageId: null });
  const rename = { ...scope, title: "Répliques   d’Iris" };
  await expect(bob.mutation(agent.studio.renameConversation, rename)).rejects.toThrow("introuvable");
  await expect(alice.mutation(agent.studio.renameConversation, { ...rename, draftKey: crypto.randomUUID() }))
    .rejects.toThrow("introuvable");
  for (const title of ["   ", "a".repeat(maxConversationTitle + 1)]) {
    await expect(alice.mutation(agent.studio.renameConversation, { ...scope, title })).rejects.toThrow("titre");
  }
  const requests = answer("Titre non sollicité");
  await alice.mutation(agent.turns.send, { ...sendArgs, ...scope });
  await queued.shift()();
  expect(requests[0].required).not.toContain("conversationTitle");
  const list = async () => (await alice.query(agent.studio.conversations, { draftKey }))[1];
  expect(await list()).toMatchObject({ title: "Iris", pageId: null, role: "writer" });
  await alice.mutation(agent.studio.renameConversation, rename);
  expect((await list()).title).toBe("Répliques d’Iris");
});

test("les anciens fils retrouvent leur page et un titre généré invalide ne bloque pas la réponse", async () => {
  const { alice, queued, t } = await setup();
  answer("x".repeat(maxConversationTitle + 1));
  await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await t.run(async (ctx) => {
    const thread = await ctx.db.query("agentThreads").unique();
    await ctx.db.patch(thread._id, { lastMessageAt: undefined, pageId: undefined });
  });
  const [thread] = await alice.query(agent.studio.conversations, { draftKey });
  expect(thread).toMatchObject({ pageId: "p1", title: sendArgs.text, completion: { status: "answered" } });
});
