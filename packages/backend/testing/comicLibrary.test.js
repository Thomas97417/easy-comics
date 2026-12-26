import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { paginationOpts, setup } from "./comicLibraryFixtures";

afterEach(() => mock.restore());

const collections = api.comicCollections;
const library = api.comicLibrary;

test("les favoris et les collections restent privés, indépendants et sans doublons", async () => {
  const { t, a, b, first, seriesId, list, set, read } = await setup();
  const shelf = await a.mutation(collections.create, { name: "  À deux  ", seriesId });
  const other = await a.mutation(collections.create, { name: "Relectures" });
  await expect(a.mutation(collections.create, { name: "à DEUX" })).rejects.toThrow("déjà");
  await expect(a.mutation(collections.create, { name: "  " })).rejects.toThrow("nom");
  await expect(b.mutation(collections.rename, { collectionId: shelf, name: "Vol" })).rejects.toThrow("introuvable");
  await expect(b.mutation(collections.remove, { collectionId: shelf })).rejects.toThrow("introuvable");
  await expect(b.mutation(collections.setItem, { seriesId, shelf, selected: true })).rejects.toThrow("introuvable");
  await expect(t.mutation(collections.create, { name: "Privé" })).rejects.toThrow("Connectez-vous");
  expect((await b.query(library.list, { shelf, paginationOpts })).page).toEqual([]);
  expect(await b.query(collections.list, { seriesId })).toEqual({ favorite: false, later: false, collections: [] });
  await a.mutation(collections.rename, { collectionId: shelf, name: "En famille" });
  for (const item of [shelf, other, "later", "favorite", "favorite"]) await set(item);
  expect(await a.query(collections.list, { seriesId })).toMatchObject({
    favorite: true, later: true, collections: [{ name: "En famille", selected: true }, { selected: true }],
  });
  expect(await list("favorite")).toHaveLength(1);
  expect(await list("following")).toEqual([]);
  expect((await a.query(api.comicSeries.get, { seriesId })).viewer.liked).toBe(false);
  await a.mutation(collections.remove, { collectionId: shelf });
  expect(await list(shelf)).toEqual([]);
  expect(await list(other)).toHaveLength(1);
  await read(first);
  expect(await list("later")).toEqual([]);
  expect(await list("favorite")).toMatchObject([{ resume: true }]);
  await set("favorite", false);
  expect(await list("favorite")).toEqual([]);
  await set(other, false);
  expect(await list(other)).toEqual([]);
});

test("terminer, relire puis recevoir une suite publique conserve une visite par chapitre", async () => {
  const { t, first, read, items, publish, list, follow } = await setup();
  const second = await publish(2);
  await read(first, true);
  expect(await list("finished")).toEqual([]);
  expect(await items(library.unread)).toEqual([]);
  await read(second, true);
  expect(await list("finished")).toMatchObject([{ title: "Jade", finished: true }]);
  await read(first);
  expect(await items(library.history)).toEqual([first, second]);
  await follow(true);
  const third = await publish(3, true);
  expect(await items(library.unread)).toEqual([]);
  const fourth = await publish(4);
  expect(await list("finished")).toEqual([]);
  expect(await items(library.unread)).toEqual([fourth]);
  expect(await list("following")).toMatchObject([{ publicationId: fourth, resume: true }]);
  await read(fourth);
  await read(fourth, true);
  await read(first);
  expect(await items(library.unread)).toEqual([]);
  expect(await items(library.history)).toEqual([first, fourth, second]);
  await t.run(ctx => ctx.db.patch(second, { isPrivate: true }));
  expect(await items(library.history)).toEqual([first, fourth]);
  expect(await items(library.history)).not.toContain(third);
});

test("les nouveautés suivent les ouvertures des chapitres, indépendamment des notifications et des pages", async () => {
  const { t, a, b, follow, read, items, publish, first } = await setup();
  await follow(true);
  const second = await publish(2);
  const third = await publish(3);
  await t.mutation(internal.comicNotifications.deliver, { publicationId: second, source: "series", cursor: null });
  const [notification] = (await a.query(api.comicNotifications.listMine, { paginationOpts })).page;
  await a.mutation(api.comicNotifications.markRead, { notificationId: notification._id });
  const page = (query, cursor = null) => a.query(query, { paginationOpts: { numItems: 1, cursor } });
  const start = await page(library.unread);
  expect(start.page).toMatchObject([{ publicationId: third }]);
  expect((await page(library.unread, start.continueCursor)).page).toMatchObject([{ publicationId: second }]);
  await read(third);
  expect(await items(library.unread)).toEqual([second]);
  await read(first);
  expect(await items(library.unread)).toEqual([second]);
  spyOn(Date, "now").mockReturnValue(Date.now() + 1000);
  const standalone = await publish();
  await read(standalone);
  expect(await items(library.history)).toEqual([standalone, first, third]);
  for (const source of [library.history, library.unread]) {
    for (const visitor of [b, t]) expect((await visitor.query(source, { paginationOpts })).page).toEqual([]);
  }
  await t.mutation(internal.comicReading.removeUser, { userId: "alice" });
  expect(await items(library.history)).toEqual([]);
});

test("les nouveautés atteignent une série plus ancienne après une page entière de suivis sans parution", async () => {
  const { a, t, follow, publish, first, read } = await setup();
  await read(first);
  await follow(true);
  await t.run(async ctx => {
    for (let i = 0; i < 70; i++) {
      const seriesId = await ctx.db.insert("series", {
        ownerId: "camille", title: "En pause " + i, description: "", chapterCount: 0, likeCount: 0,
      });
      await ctx.db.insert("seriesLikes", { seriesId, userId: "alice", separateLike: true });
    }
  });
  const next = await publish(2);
  const start = await a.query(library.unread, { paginationOpts });
  expect(start.isDone).toBe(false);
  expect(start.page).toEqual([]);
  const end = await a.query(library.unread, { paginationOpts: { ...paginationOpts, cursor: start.continueCursor } });
  expect(end.page).toMatchObject([{ publicationId: next }]);
  expect(end.isDone).toBe(true);
});

test("les anciens marque-pages ne font pas remonter les chapitres déjà parcourus parmi les nouveautés", async () => {
  const { t, seriesId, follow, read, items, publish } = await setup();
  await follow(true);
  await publish(2);
  const third = await publish(3);
  await t.run(ctx => ctx.db.insert("comicReadingProgress", {
    userId: "alice", targetId: seriesId, completedThrough: 3, nextWasAvailable: false,
    progress: { publicationId: third, mode: "page", index: 1, zoom: 100, x: 0, y: 0 },
  }));
  const fourth = await publish(4);
  expect(await items(library.history)).toEqual([third]);
  expect(await items(library.unread)).toEqual([fourth]);
  const fifth = await publish(5);
  await read(fifth, true);
  expect(await items(library.unread)).toEqual([fourth]);
  await read(fourth);
  expect(await items(library.unread)).toEqual([]);
});

test("une série privée disparaît des listes et le compte supprimé perd ses classements", async () => {
  const { t, a, b, first, seriesId, list, set, read } = await setup();
  await a.mutation(collections.create, { name: "Albums", seriesId });
  await b.mutation(collections.create, { name: "Autres" });
  await set("favorite");
  await read(first, true);
  await t.run(async ctx => {
    await ctx.db.patch(first, { isPrivate: true });
    await ctx.db.patch(seriesId, { privateChapterCount: 1 });
  });
  expect(await list("favorite")).toEqual([]);
  expect(await list("finished")).toEqual([]);
  await expect(set("later")).rejects.toThrow("introuvable");
  await t.mutation(internal.comicReading.removeUser, { userId: "alice" });
  expect(await a.query(collections.list, { seriesId })).toEqual({ later: false, favorite: false, collections: [] });
  expect((await b.query(collections.list, {})).collections).toHaveLength(1);
});

test("les cœurs n’abonnent pas, les suivis ne votent pas et seule la fin du suivi retire la cloche", async () => {
  const { t, a, seriesId, first, follow, like, publish, list } = await setup();
  const state = () => a.query(api.comicSeries.get, { seriesId });
  await like(true);
  await like(true);
  expect(await state()).toMatchObject({ likeCount: 1, followCount: 0, viewer: { liked: true, followedSeries: false } });
  expect(await list("following")).toEqual([]);
  expect(await list("favorite")).toEqual([]);
  await expect(a.mutation(api.chapterAlerts.setSeries, { seriesId, subscribed: true })).rejects.toThrow("Suivez");
  const next = await publish(2);
  await t.mutation(internal.comicNotifications.deliver, { publicationId: next, source: "series", cursor: null });
  expect(await a.query(api.comicNotifications.hasUnread, {})).toBe(false);
  await follow(true);
  await follow(true);
  await a.mutation(api.chapterAlerts.setSeries, { seriesId, subscribed: true });
  await like(false);
  expect(await state()).toMatchObject({ likeCount: 0, followCount: 1, viewer: { liked: false, followedSeries: true } });
  expect(await a.query(api.chapterAlerts.preferences, { seriesId })).toMatchObject({ subscribed: true });
  expect(await a.query(api.comicPublications.get, { publicationId: first })).toMatchObject({
    series: { likeCount: 0, follows: 1 }, viewer: { liked: false, likedSeries: false, followedSeries: true },
  });
  await like(true);
  await follow(false);
  expect(await state()).toMatchObject({ likeCount: 1, followCount: 0, viewer: { liked: true, followedSeries: false } });
  expect(await a.query(api.chapterAlerts.preferences, { seriesId })).toMatchObject({ subscribed: false });
});

test("le premier changement d’une ancienne réaction conserve l’autre choix et les compteurs", async () => {
  const { t, a, b, seriesId, follow } = await setup();
  await t.run(async ctx => {
    for (const userId of ["alice", "bob"]) await ctx.db.insert("seriesLikes", {
      seriesId, userId, chapterEmail: { token: userId, since: 5 },
    });
    await ctx.db.patch(seriesId, { likeCount: 2 });
  });
  const state = reader => reader.query(api.comicSeries.get, { seriesId });
  expect(await state(a)).toMatchObject({ likeCount: 2, followCount: 2, viewer: { liked: true, followedSeries: true } });
  await follow(false);
  await b.mutation(api.comicInteractions.likeSeries, { seriesId, liked: false });
  expect(await state(a)).toMatchObject({ likeCount: 1, followCount: 1, viewer: { liked: true, followedSeries: false } });
  expect(await state(b)).toMatchObject({ viewer: { liked: false, followedSeries: true } });
  expect(await b.query(api.chapterAlerts.preferences, { seriesId })).toMatchObject({ subscribed: true });
  await follow(true);
  expect(await state(a)).toMatchObject({ likeCount: 1, followCount: 2 });
  expect(await a.query(api.chapterAlerts.preferences, { seriesId })).toMatchObject({ subscribed: false });
});

test("le tri par suivis ignore les cœurs et la suppression d’un compte retire les deux réactions", async () => {
  const { t, a, seriesId, follow, like } = await setup();
  await t.run(async ctx => {
    await ctx.db.insert("seriesLikes", { seriesId, userId: "bob" });
    await ctx.db.patch(seriesId, { likeCount: 1 });
  });
  const state = () => a.query(api.comicSeries.get, { seriesId });
  const ranking = () => t.run(async ctx => (await ctx.db.query("seriesCatalog")
    .withIndex("by_series", q => q.eq("seriesId", seriesId)).first()).likeCount);
  await follow(true);
  expect(await ranking()).toBe(2);
  await like(true);
  await like(false);
  expect(await ranking()).toBe(2);
  await like(true);
  await t.mutation(internal.comicInteractions.removeUser, { userId: "alice" });
  expect(await state()).toMatchObject({ likeCount: 1, followCount: 1, viewer: { liked: false, followedSeries: false } });
  expect(await ranking()).toBe(1);
  await t.mutation(internal.comicInteractions.removeUser, { userId: "bob" });
  expect(await state()).toMatchObject({ likeCount: 0, followCount: 0 });
  expect(await ranking()).toBe(0);
});
