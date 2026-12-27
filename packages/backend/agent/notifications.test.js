import { seedFile } from "../testing/objects";
import { afterEach, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { agent, draftKey, provider, restoreMocks, sendArgs, setup } from "./fixtures";

const pagination = { paginationOpts: { cursor: null, numItems: 10 } };

afterEach(restoreMocks);

test("une nouvelle pause dans le même fil garde sa propre pastille sans alerte de compte", async () => {
  const { alice, bob } = await setup();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  const current = async () => (await alice.query(agent.studio.conversations, { draftKey }))[0].completion;
  await alice.mutation(agent.steps.pause, { id });
  const first = await current();
  await alice.mutation(agent.studio.markCompletionRead, { draftKey, completionId: first.id });
  await alice.mutation(agent.turns.resume, { id });
  await alice.mutation(agent.steps.pause, { id });
  const second = await current();
  expect(second.id).not.toBe(first.id);
  expect(second).toMatchObject({ status: "paused", unread: true });
  await alice.mutation(agent.studio.markCompletionRead, { draftKey, completionId: first.id });
  await bob.mutation(agent.studio.markCompletionRead, { draftKey, completionId: second.id });
  expect(await current()).toEqual(second);
  expect(await alice.query(api.comicNotifications.hasUnread, {})).toBe(false);
  expect((await alice.query(agent.studio.recentCompletions, {})).items).toEqual([]);
  await alice.mutation(agent.studio.setConversationArchived, { draftKey, archived: true });
  await alice.mutation(agent.studio.setConversationArchived, { draftKey, archived: false });
  expect(await current()).toEqual({ ...second, unread: false });
});

test("l’agent notifie les validations dans la cloche du compte et dans le flux de toasts", async () => {
  const { t, alice, bob, queued, timeouts } = await setup();
  const conversation = { draftKey, conversationKey: crypto.randomUUID() };
  await alice.mutation(agent.studio.createConversation, conversation);
  provider();

  const id = await alice.mutation(agent.turns.send, { ...sendArgs, ...conversation });
  await queued.shift()();
  const [approval] = (await alice.query(api.comicNotifications.listMine, pagination)).page;
  expect(approval).toMatchObject({ kind: "agent", ...conversation, status: "approval", title: sendArgs.text, read: false });
  expect(await alice.query(api.comicNotifications.hasUnread, {})).toBe(true);
  expect(await alice.query(agent.studio.recentCompletions, {})).toMatchObject({
    ownerId: "alice",
    items: [{ ...conversation, status: "approval", unread: true }],
  });
  expect(await t.query(agent.studio.recentCompletions, {})).toBeNull();
  expect((await bob.query(agent.studio.recentCompletions, {})).items).toEqual([]);
  await bob.mutation(api.comicNotifications.markRead, { notificationId: approval._id });
  expect(await alice.query(api.comicNotifications.hasUnread, {})).toBe(true);

  await alice.mutation(agent.turns.approve, { id, changes: [] });
  expect(await alice.query(api.comicNotifications.hasUnread, {})).toBe(false);
  await queued.shift()();
  await queued.shift()();
  const [ready, previous] = (await alice.query(api.comicNotifications.listMine, pagination)).page;
  expect(ready).toMatchObject({ kind: "agent", ...conversation, status: "ready", read: false });
  expect(previous).toMatchObject({ _id: approval._id, read: true });
  for (const timeout of timeouts) await timeout();
  expect((await alice.query(api.comicNotifications.listMine, pagination)).page).toHaveLength(2);

  const [completion] = (await alice.query(agent.studio.recentCompletions, {})).items;
  expect(completion).toMatchObject({ status: "ready", unread: true });
  await alice.mutation(agent.studio.markCompletionRead, { ...conversation, completionId: completion.id });
  expect(await alice.query(api.comicNotifications.hasUnread, {})).toBe(false);
  expect((await alice.query(agent.studio.recentCompletions, {})).items[0].unread).toBe(false);
});

test("une réponse simple reste disponible pour un toast sans nouvelle demande de validation", async () => {
  const { t, alice, bob, queued } = await setup();
  provider({ message: "Voici quelques idées.", commands: [] });
  await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  expect((await alice.query(agent.studio.recentCompletions, {})).items).toMatchObject([
    { draftKey, status: "answered", unread: true },
  ]);
  expect((await alice.query(api.comicNotifications.listMine, pagination)).page).toEqual([]);

  expect(await alice.query(api.comicProjects.getMineByDraft, { draftKey })).toBeNull();
  const projectId = await t.run(async (ctx) => ctx.db.insert("comicProjects", {
    draftKey, ownerId: "alice", title: "Voyage", pageCount: 1,
    original: await seedFile(ctx, new Blob(["planche"])), revision: 1, updatedAt: Date.now(),
  }));
  expect(await alice.query(api.comicProjects.getMineByDraft, { draftKey })).toBe(projectId);
  expect(await bob.query(api.comicProjects.getMineByDraft, { draftKey })).toBeNull();
});
