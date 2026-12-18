import { afterEach, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { agent, draftKey, messageArgs, provider, restoreMocks, sendArgs, setup } from "./fixtures";

afterEach(restoreMocks);

test("archiver le dernier fil masque aussi le fil principal implicite sans renuméroter les autres", async () => {
  const { alice, bob } = await setup();
  const main = { draftKey };
  const second = { draftKey, conversationKey: crypto.randomUUID() };
  const list = (archived = false) => alice.query(agent.studio.conversations, { draftKey, archived });
  const archive = (scope) => alice.mutation(agent.studio.setConversationArchived, { ...scope, archived: true });
  expect(await list(true)).toEqual([]);
  await alice.mutation(agent.studio.createConversation, second);
  await alice.mutation(agent.studio.selectConversation, second);
  await expect(bob.mutation(agent.studio.setConversationArchived, { ...second, archived: true })).rejects.toThrow("introuvable");
  await expect(archive({ ...second, draftKey: crypto.randomUUID() })).rejects.toThrow("introuvable");
  await archive(main);
  expect(await list()).toMatchObject([{ conversationKey: second.conversationKey, title: "Conversation 2", lastSelected: true }]);
  await archive(second);
  expect(await list()).toEqual([]);
  const archived = await list(true);
  expect(archived.map((item) => item.title)).toEqual(["Conversation 1", "Conversation 2"]);
  expect(archived.every((item) => !!item.archivedAt && !item.lastSelected)).toBe(true);
  await archive(second);
  expect(await list(true)).toEqual(archived);
  await expect(alice.mutation(agent.studio.selectConversation, second)).rejects.toThrow("archivée");
  await expect(alice.mutation(agent.studio.selectConversation, main)).rejects.toThrow("archivée");
  expect(await bob.query(agent.studio.conversations, main)).toMatchObject([{ title: "Conversation 1" }]);
  await alice.mutation(agent.studio.setConversationArchived, { ...second, archived: false });
  expect(await list()).toMatchObject([{ title: "Conversation 2", lastSelected: true }]);
  expect(await list(true)).toHaveLength(1);
});

test("les archives conservent les messages et les validations sans laisser de notification en attente", async () => {
  const { alice, queued } = await setup();
  const scope = { draftKey, conversationKey: crypto.randomUUID() };
  await alice.mutation(agent.studio.createConversation, { ...scope, title: "Les quais", role: "illustrator", pageId: null });
  provider();
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, ...scope });
  await queued.shift()();
  const messages = () => alice.query(agent.studio.messages, { ...messageArgs, ...scope });
  const history = await messages();
  expect(await alice.query(api.comicNotifications.hasUnread, {})).toBe(true);
  await alice.mutation(agent.studio.setConversationArchived, { ...scope, archived: true });
  expect(await alice.query(api.comicNotifications.hasUnread, {})).toBe(false);
  expect((await alice.query(agent.studio.recentCompletions, {})).items).toEqual([]);
  expect(await alice.query(agent.studio.conversations, { draftKey })).toMatchObject([{ lastSelected: true }]);
  expect(await alice.query(agent.studio.conversations, { draftKey, archived: true })).toMatchObject([
    { title: "Les quais", role: "illustrator", pageId: null, completion: { status: "approval", unread: false } },
  ]);
  await expect(alice.mutation(agent.turns.approve, { id, changes: [] })).rejects.toThrow("Restaurez");
  await expect(alice.mutation(agent.turns.send, { ...sendArgs, ...scope, requestId: crypto.randomUUID() })).rejects.toThrow("Restaurez");
  await alice.mutation(agent.studio.setConversationArchived, { ...scope, archived: false });
  expect(await messages()).toEqual(history);
  expect(await alice.query(agent.studio.get, scope)).toMatchObject({ archived: false, active: id });
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  expect(queued).toHaveLength(1);
});

test("une demande terminée dans les archives ne réactive ni le fil ni les notifications", async () => {
  const { alice, queued } = await setup();
  provider();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await alice.mutation(agent.studio.setConversationArchived, { draftKey, archived: true });
  await queued.shift()();
  expect(await alice.query(agent.studio.conversations, { draftKey })).toEqual([]);
  expect((await alice.query(agent.studio.recentCompletions, {})).items).toEqual([]);
  expect(await alice.query(api.comicNotifications.hasUnread, {})).toBe(false);
  expect(await alice.query(agent.studio.get, { draftKey })).toMatchObject({ active: id, archived: true });
  await alice.mutation(agent.studio.setConversationArchived, { draftKey, archived: false });
  expect(await alice.query(agent.studio.conversations, { draftKey })).toMatchObject([
    { working: false, completion: { status: "approval", unread: false } },
  ]);
});
