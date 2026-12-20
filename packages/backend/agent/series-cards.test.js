import { seedFile } from "../testing/objects";
import { afterEach, expect, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { defaultOptions } from "./commands";
import { agent, draftKey, provider, requestsTo, restoreMocks, routerText, sendArgs, setup } from "./fixtures";

afterEach(restoreMocks);

const story = { kind: "story", name: "Histoire et univers", description: "Le phare abrite un secret." };
const iris = { kind: "character", name: "Iris", description: "Manteau ocre." };
const style = { kind: "style", name: "Nuit", description: "Encre bleue." };
const fresh = (seriesId) => ({ seriesId, draftKey: crypto.randomUUID() });
const get = (user, scope) => user.query(agent.studio.get, scope);
const series = async (user, notes) => (await user.mutation(api.comicSeries.create, {
  title: "Le phare", description: "", notes,
}))._id;
const save = (user, scope, data) => user.mutation(agent.studio.saveCard, { ...scope, ...data });
const store = async (t, key, targetSeries) => {
  const original = await t.run((ctx) => seedFile(ctx, new Blob([key])));
  const { project } = await t.mutation(internal.comicProjects.store, {
    ownerId: "alice", draftKey: key, targetSeries, original, title: "Le retour", revision: 0, pageCount: 1,
  });
  return { original, project };
};

test("les images et styles sont partagés avant sauvegarde, sans partager les autres fichiers ni le récit", async () => {
  const { t, alice, bob, queued } = await setup();
  const seriesId = await series(alice);
  const first = { draftKey, seriesId };
  const next = fresh(seriesId);
  const unrelated = fresh(await series(alice));
  const image = await t.run(async (ctx) => {
    await ctx.db.insert("agentMemories", { ownerId: "alice", draftKey, pages: [
      { pageId: "p1", fingerprint: "a".repeat(64), summary: "Iris est ici." },
    ] });
    return ctx.db.insert("agentFiles", {
      draftKey, ownerId: "alice", storage: await seedFile(ctx, new Blob(["iris"], { type: "image/jpeg" })),
    });
  });
  await save(alice, first, { ...iris, image });
  await save(alice, next, style);
  const chapter = await get(alice, next);
  const [person, ink] = chapter.cards;
  expect(chapter.series).toEqual({ id: seriesId, title: "Le phare" });
  expect(person).toMatchObject({ ...iris, image, draftKey, enabled: true });
  expect(chapter.memory).toEqual([]);
  expect((await get(alice, first)).memory[0].summary).toBe("Iris est ici.");
  expect((await get(alice, first)).cards[1]).toMatchObject(style);
  expect((await get(alice, unrelated)).cards).toEqual([]);
  expect((await get(bob, first)).cards).toEqual([]);
  await expect(save(bob, first, iris)).rejects.toThrow("série");
  await expect(save(alice, unrelated, { ...iris, id: person._id })).rejects.toThrow("introuvable");
  await expect(alice.mutation(agent.studio.removeCard, { ...unrelated, id: person._id })).rejects.toThrow("introuvable");
  await expect(save(alice, next, { ...style, image })).rejects.toThrow("introuvable");
  await expect(alice.mutation(agent.turns.send, { ...sendArgs, ...next, attachments: [image] })).rejects.toThrow("introuvable");
  await save(alice, next, { ...iris, id: person._id, name: "Mina", image });
  expect((await get(alice, first)).cards[0]).toMatchObject({ name: "Mina", image, draftKey });
  await alice.mutation(agent.studio.setCardEnabled, { ...next, id: ink._id, enabled: false });
  expect((await get(alice, first)).cards[1].enabled).toBe(true);
  expect((await get(alice, next)).cards[1].enabled).toBe(false);
  expect((await get(alice, { ...next, conversationKey: crypto.randomUUID() })).cards[1].enabled).toBe(true);
  provider({
    message: "Le port.",
    commands: [{ tool: "generateImage", pageId: "p1", id: "scene", prompt: "Le port",
      bounds: { x: 0, y: 0, width: 900, height: 600 } }],
  });
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, ...next, expectedCardIds: [person._id] });
  await alice.mutation(agent.studio.removeCard, { ...first, id: person._id });
  await queued.shift()();
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await queued.shift()();
  const [chat] = await requestsTo("/chat/completions");
  const [drawing] = await requestsTo("/images");
  const url = "data:image/jpeg;base64," + Buffer.from("iris").toString("base64");
  expect(chat.messages[1].content.at(-1).image_url.url).toBe(url);
  expect(drawing.input_references[0].image_url.url).toBe(url);
  expect(JSON.stringify(chat.messages)).not.toContain(draftKey);
  expect(drawing.prompt).not.toContain(style.description);
  expect((await get(alice, next)).cards).toHaveLength(1);
});

test("la fiche privée et les anciens scénarios ne forment qu’une fiche, avec conservation des interrupteurs", async () => {
  const { t, alice, queued } = await setup();
  const notes = "Lieu récurrent · le phare";
  const seriesId = await series(alice, notes);
  const other = fresh(seriesId);
  await store(t, draftKey, seriesId);
  await store(t, other.draftKey, seriesId);
  await t.run(async (ctx) => {
    const origin = { ownerId: "alice", draftKey };
    const id = await ctx.db.insert("agentCards", { ...origin, ...story });
    await ctx.db.insert("agentCards", { ...origin, draftKey: other.draftKey, ...story });
    await ctx.db.insert("agentCards", { ...origin, ...iris });
    await ctx.db.insert("agentThreads", { ...origin, settings: defaultOptions, disabledCardIds: [id] });
  });
  const combined = notes + "\n\n" + story.description;
  const { cards } = await get(alice, fresh(seriesId));
  expect(cards).toHaveLength(2);
  expect(cards[0]).toMatchObject({ kind: "story", description: combined, enabled: true });
  expect((await get(alice, { draftKey })).cards[0].enabled).toBe(false);
  const mine = () => alice.query(api.comicSeries.getMine, { seriesId });
  expect((await mine()).notes).toBe(combined);
  const update = (value, previousNotes) => alice.mutation(api.comicSeries.setTags, {
    seriesId, tags: [], notes: value, previousNotes,
  });
  await update("La côte.", combined);
  expect((await get(alice, { draftKey })).cards[0]).toMatchObject({ description: "La côte.", enabled: false });
  await save(alice, other, { ...story, id: cards[0]._id, previousText: "La côte." });
  expect((await mine()).notes).toBe(story.description);
  await expect(update("Conflit", "La côte.")).rejects.toThrow("a changé");
  expect(await alice.query(api.comicSeries.previousEpisodes, other)).toBeNull();
  const context = JSON.stringify({ ...JSON.parse(sendArgs.context), seriesNotes: "Anciennes notes", previousEpisodes: [] });
  provider({ message: "D’accord.", commands: [] });
  await alice.mutation(agent.turns.send, { ...sendArgs, context });
  await queued.shift()();
  const [chat] = await requestsTo("/chat/completions");
  const input = JSON.parse(routerText(chat.messages[1]));
  expect(input.storyGuide).toBeUndefined();
  expect(input.readProject.seriesNotes).toBeUndefined();
  expect(input.readProject.previousEpisodes).toEqual([]);
  await alice.mutation(agent.studio.removeCard, { ...other, id: cards[0]._id });
  expect((await mine()).notes).toBeUndefined();
  expect((await get(alice, { draftKey })).cards.map((item) => item.name)).toEqual(["Iris"]);
});

test("un ancien brouillon local retrouve ses fiches, conserve ses choix et fusionne les longs textes sans perte", async () => {
  const { t, alice } = await setup();
  const first = { draftKey };
  await save(alice, first, { ...story, description: "a".repeat(6000) });
  await save(alice, first, iris);
  const { cards: [guide] } = await get(alice, first);
  await alice.mutation(agent.studio.setCardEnabled, { draftKey, id: guide._id, enabled: false });
  const seriesId = await series(alice, "Paris");
  const local = { ...first, seriesId };
  expect((await get(alice, local)).pendingCard).toBeTruthy();
  await alice.mutation(agent.studio.syncSeriesCards, local);
  const next = fresh(seriesId);
  const after = await get(alice, next);
  expect(after.pendingCard).toBeUndefined();
  expect(after.cards[0].description).toBe("Paris\n\n" + "a".repeat(6000));
  expect(after.cards[1]).toMatchObject(iris);
  expect((await get(alice, local)).cards[0].enabled).toBe(false);
  await save(alice, next, { ...story, id: after.cards[0]._id });
  expect((await get(alice, local)).cards[0]).toMatchObject({ description: story.description, enabled: false });
  await store(t, draftKey, seriesId);
  expect((await get(alice, first)).cards[0].enabled).toBe(false);
  await alice.mutation(agent.studio.setCardEnabled, { draftKey, id: after.cards[0]._id, enabled: true });
  expect((await get(alice, first)).cards[0].enabled).toBe(true);
});

test("une série conserve les anciennes fiches au-delà de huit et limite les références d’un envoi", async () => {
  const { t, alice } = await setup();
  const seriesId = await series(alice);
  const next = fresh(seriesId);
  await store(t, draftKey, seriesId);
  await store(t, next.draftKey, seriesId);
  await t.run(async (ctx) => {
    for (let i = 0; i < 9; i++) await ctx.db.insert("agentCards", {
      ...iris, ownerId: "alice", draftKey: i < 5 ? draftKey : next.draftKey, name: "Iris " + i,
    });
  });
  const { cards } = await get(alice, { draftKey });
  expect(cards).toHaveLength(9);
  await expect(alice.mutation(agent.turns.send, sendArgs)).rejects.toThrow("huit");
  await alice.mutation(agent.studio.setCardEnabled, { draftKey, id: cards[0]._id, enabled: false });
  const id = await alice.mutation(agent.turns.send, sendArgs);
  expect(await t.run(async (ctx) => (await ctx.db.get(id)).cards.length)).toBe(8);
  expect((await get(alice, next)).cards.filter((card) => card.enabled)).toHaveLength(9);
});

test("publier le premier chapitre rattache les fiches du brouillon et la série publiée prime ensuite", async () => {
  const { t, alice } = await setup();
  await save(alice, { draftKey }, story);
  await save(alice, { draftKey }, style);
  const { project, original } = await store(t, draftKey);
  const { publicationId } = await t.mutation(internal.comics.publishing.publish, {
    ownerId: "alice", name: "Alice", projectId: project._id, description: "", revision: 1, pages: [original],
  });
  const seriesId = await t.run(async (ctx) => (await ctx.db.get(publicationId)).seriesId);
  const next = fresh(seriesId);
  const wrong = await series(alice);
  await t.run((ctx) => ctx.db.patch(project._id, { targetSeries: wrong }));
  expect((await get(alice, { draftKey, seriesId: wrong })).series.id).toBe(seriesId);
  await expect(save(alice, { draftKey, seriesId: wrong }, iris)).rejects.toThrow("série");
  expect((await get(alice, next)).cards.map((card) => card.kind)).toEqual(["story", "style"]);
  expect((await get(alice, fresh(wrong))).cards).toEqual([]);
  await save(alice, next, iris);
  expect((await get(alice, { draftKey })).cards).toHaveLength(3);
});
