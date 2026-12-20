import { seedFile } from "../testing/objects";
import { afterEach, expect, jest, mock, spyOn, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { createConvexTest } from "../testing/convex";

afterEach(() => mock.restore());

async function setup() {
  const t = createConvexTest({
    "./auth.ts": () => import("../convex/auth"),
    "./comicReading.ts": () => import("../convex/comicReading"),
  });
  const viewer = spyOn(authComponent, "safeGetAuthUser").mockResolvedValue({ _id: "alice" });
  const ids = await t.run(async (ctx) => {
    const page = await seedFile(ctx, new Blob(["planche"]));
    const creatorId = await ctx.db.insert("creators", { userId: "auteur", name: "Camille" });
    const series = await ctx.db.insert("series", {
      ownerId: "auteur", title: "L’envol", description: "", chapterCount: 2, likeCount: 0,
    });
    const chapter = { title: "Ciel", creatorId, description: "", pages: [page, page], likeCount: 0, commentCount: 0 };
    const first = await ctx.db.insert("publications", { ...chapter, seriesId: series, chapter: 1 });
    const second = await ctx.db.insert("publications", { ...chapter, seriesId: series, chapter: 2 });
    const standalone = await ctx.db.insert("publications", chapter);
    return { series, first, second, standalone };
  });
  return {
    ...ids, t, viewer,
    read: (targetId) => t.query(api.comicReading.get, { targetId }),
    list: async () => (await t.query(api.comicReading.list, {
      paginationOpts: { cursor: null, numItems: 8 },
    })).page,
    mode: (mode, expectedUserId = "alice") => t.mutation(api.comicReading.setMode, { expectedUserId, mode }),
    save: (progress, expectedUserId = "alice", reachedEnd) =>
      t.mutation(api.comicReading.save, { expectedUserId, progress, reachedEnd }),
  };
}

const position = { index: 1, mode: "scroll", x: 0.6, y: -0.12, zoom: 150 };

test("un seul marque-page par série, un par publication indépendante et un mode pour le compte", async () => {
  const { read, save, mode, series, first, second, standalone } = await setup();
  expect(await read(series)).toEqual({ userId: "alice", mode: null, progress: null });
  await mode("scroll");
  await save({ ...position, publicationId: first });
  const progress = { ...position, publicationId: second };
  await save(progress);
  expect(await read(series)).toEqual({ userId: "alice", mode: "scroll", progress });
  expect((await read(first)).progress).toBeNull();
  await mode("spread");
  const other = { ...position, mode: "page", publicationId: standalone };
  await save(other);
  expect(await read(standalone)).toEqual({ userId: "alice", mode: "spread", progress: other });
  expect(await read(series)).toEqual({ userId: "alice", mode: "spread", progress });
});

test("les sessions et l’effacement d’un compte sont isolés", async () => {
  const { t, read, save, mode, viewer, series, first, second } = await setup();
  const progress = { ...position, publicationId: first };
  await save(progress);
  await mode("spread");
  viewer.mockResolvedValue(null);
  expect(await read(series)).toBeNull();
  await expect(save(progress)).rejects.toThrow("Connectez-vous");
  await expect(mode("page")).rejects.toThrow("Connectez-vous");

  viewer.mockResolvedValue({ _id: "bob" });
  expect(await read(series)).toEqual({ userId: "bob", mode: null, progress: null });
  await expect(save(progress)).rejects.toThrow("session");
  await expect(mode("scroll")).rejects.toThrow("session");
  const other = { ...position, publicationId: second };
  await save(other, "bob");
  await mode("scroll", "bob");
  await t.mutation(internal.comicReading.removeUser, { userId: "alice" });
  expect(await read(series)).toEqual({ userId: "bob", mode: "scroll", progress: other });
  viewer.mockResolvedValue({ _id: "alice" });
  expect(await read(series)).toEqual({ userId: "alice", mode: null, progress: null });
});

test("la reprise ignore les chapitres retirés et refuse les positions impossibles", async () => {
  const { t, read, save, series, first } = await setup();
  const progress = { ...position, publicationId: first };
  for (const invalid of [{ index: 2 }, { index: 0.5 }, { zoom: 301 }, { x: -0.5 }, { y: Infinity }]) {
    await expect(save({ ...progress, ...invalid })).rejects.toThrow("Position");
  }
  await save(progress);
  await t.run((ctx) => ctx.db.patch(first, { isPrivate: true }));
  expect((await read(series)).progress).toBeNull();
  await expect(save(progress)).rejects.toThrow("introuvable");
  await t.run((ctx) => ctx.db.delete(first));
  expect((await read(series)).progress).toBeNull();
});

test("l’accueil classe les séries du compte par dernière lecture et exclut les chapitres indisponibles", async () => {
  const { t, save, viewer, first, second, standalone, list } = await setup();
  const another = await t.run(async (ctx) => {
    const seriesId = await ctx.db.insert("series", {
      ownerId: "auteur", title: "Orage", description: "", chapterCount: 1, likeCount: 0,
    });
    const { _id, _creationTime, ...chapter } = await ctx.db.get(first);
    return ctx.db.insert("publications", { ...chapter, seriesId });
  });
  const now = spyOn(Date, "now").mockReturnValue(1000);
  await save({ ...position, publicationId: first });
  now.mockReturnValue(2000);
  await save({ ...position, publicationId: another });
  now.mockReturnValue(3000);
  await save({ ...position, publicationId: second, index: 0 });
  await save({ ...position, publicationId: standalone });
  expect((await list()).map(({ title, chapter, index }) => [title, chapter, index])).toEqual([
    ["L’envol", 2, 0], ["Orage", 1, 1],
  ]);
  await t.run((ctx) => ctx.db.patch(second, { isPrivate: true }));
  expect((await list()).map((card) => card.title)).toEqual(["Orage"]);
  viewer.mockResolvedValue({ _id: "bob" });
  expect(await list()).toEqual([]);
  viewer.mockResolvedValue(null);
  expect(await list()).toEqual([]);
  const cards = await t.query(api.comicReading.chapters, { publicationIds: ["invalide", first, second, standalone] });
  expect(cards).toHaveLength(1);
  expect(cards[0]).toMatchObject({ title: "L’envol", publicationId: first, pageCount: 2 });
  expect(cards[0]).not.toHaveProperty("index");
});

test("la fin d’un chapitre reprend au premier chapitre public suivant, sans perdre la position en cours", async () => {
  const { t, series, first, second, list, save, read } = await setup();
  const third = await t.run(async (ctx) => {
    const { _id, _creationTime, ...entry } = await ctx.db.get(second);
    await ctx.db.patch(series, { chapterCount: 3, privateChapterCount: 1 });
    await ctx.db.patch(second, { isPrivate: true });
    return ctx.db.insert("publications", { ...entry, chapter: 3 });
  });
  const progress = { ...position, publicationId: first };
  await save(progress);
  expect(await list()).toMatchObject([{ publicationId: first, index: 1, pageOffset: -0.12 }]);
  await save(progress, "alice", true);
  expect((await read(series)).completedThrough).toBe(1);
  const target = { publicationId: third, index: 0, pageOffset: 0, isNewChapter: false };
  expect(await list()).toMatchObject([target]);
  await save({ ...progress, index: 0 });
  expect(await list()).toMatchObject([target]);
  await save({ ...progress, publicationId: third, y: 0.3 });
  expect(await list()).toMatchObject([{ publicationId: third, index: 1, pageOffset: 0.3, isNewChapter: false }]);
});

test("seule la fin visible du dernier chapitre public termine la série pour ce compte", async () => {
  const { series, first, second, list, save, viewer, read } = await setup();
  const progress = { ...position, publicationId: second };
  await save({ ...progress, publicationId: first }, "alice", true);
  expect(await list()).toMatchObject([{ publicationId: second, index: 0, isNewChapter: false }]);
  await save({ ...progress, index: 0 }, "alice", true);
  expect(await list()).toHaveLength(1);
  await save(progress);
  expect(await list()).toHaveLength(1);
  await save(progress, "alice", true);
  expect(await list()).toEqual([]);
  expect(await read(series)).toMatchObject({ progress, completedThrough: 2 });
  viewer.mockResolvedValue({ _id: "bob" });
  await expect(save(progress, "alice", true)).rejects.toThrow("session");
  await save(progress, "bob");
  expect(await list()).toHaveLength(1);
  await save({ ...progress, index: 0, mode: "spread" }, "bob", true);
  expect(await list()).toEqual([]);
});

test("le premier inédit public réactive la série même si l’ancien chapitre a été retiré", async () => {
  const { t, series, first, second, save, list, read } = await setup();
  const next = () => t.query(api.comicReading.chapters, {
    publicationIds: [], after: [{ seriesId: series, chapter: 2 }],
  });
  await save({ ...position, publicationId: second }, "alice", true);
  await save({ ...position, publicationId: first });
  expect(await list()).toEqual([]);
  const third = await t.run(async (ctx) => {
    const { _id, _creationTime, ...entry } = await ctx.db.get(first);
    await ctx.db.patch(first, { isPrivate: true });
    await ctx.db.patch(series, { chapterCount: 3, privateChapterCount: 2 });
    return ctx.db.insert("publications", { ...entry, chapter: 3, isPrivate: true });
  });
  expect(await list()).toEqual([]);
  expect(await next()).toEqual([]);
  const fourth = await t.run(async (ctx) => {
    const { _id, _creationTime, ...entry } = await ctx.db.get(second);
    await ctx.db.patch(third, { isPrivate: undefined });
    await ctx.db.patch(series, { chapterCount: 4, privateChapterCount: 1 });
    return ctx.db.insert("publications", { ...entry, chapter: 4 });
  });
  expect(await list()).toMatchObject([{ publicationId: third, index: 0, completedThrough: 2, isNewChapter: true }]);
  expect(await next()).toMatchObject([{ publicationId: third, chapter: 3 }]);
  await save({ ...position, publicationId: third });
  expect((await read(series)).completedThrough).toBeUndefined();
  expect(await list()).toMatchObject([{ publicationId: third, index: 1 }]);
  await save({ ...position, publicationId: fourth }, "alice", true);
  expect(await list()).toEqual([]);
  expect((await read(series)).completedThrough).toBe(4);
});

test("les anciennes doubles pages à jour sont masquées puis reprennent au nouveau chapitre", async () => {
  const { t, series, second, read, list } = await setup();
  const progress = { ...position, publicationId: second, index: 0, mode: "spread", zoom: 100 };
  await t.run((ctx) => ctx.db.insert("comicReadingProgress", { userId: "alice", targetId: series, progress }));
  expect(await list()).toEqual([]);
  expect((await read(series)).completedThrough).toBe(2);
  const third = await t.run(async (ctx) => {
    const { _id, _creationTime, ...entry } = await ctx.db.get(second);
    await ctx.db.patch(series, { chapterCount: 3 });
    return ctx.db.insert("publications", { ...entry, chapter: 3 });
  });
  expect(await list()).toMatchObject([{ publicationId: third, index: 0, completedThrough: 2, isNewChapter: true }]);
  const cards = await t.query(api.comicReading.chapters, { publicationIds: [second], includeNext: true });
  expect(cards[0].next).toMatchObject({ publicationId: third, chapter: 3 });
});

test("la suppression du compte Better Auth déclenche le nettoyage des lectures", async () => {
  jest.useFakeTimers();
  try {
    const { t, save, mode, viewer, first } = await setup();
    const userId = await t.run(async (ctx) => {
      const user = await authComponent.adapter(ctx)({}).create({ model: "user", data: {
        name: "Anne", email: "anne@example.org", emailVerified: true, createdAt: new Date(), updatedAt: new Date(),
      } });
      return user.id;
    });
    viewer.mockResolvedValue({ _id: userId });
    await save({ ...position, publicationId: first }, userId);
    await mode("scroll", userId);
    await t.run((ctx) => authComponent.adapter(ctx)({}).delete({
      model: "user", where: [{ field: "id", value: userId }],
    }));
    const cleanup = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").first());
    expect(cleanup).toMatchObject({ name: "comicReading:removeUser", args: [{ userId }] });
  } finally {
    jest.clearAllTimers();
    jest.useRealTimers();
  }
});

test("les paliers d’un chapitre tiennent compte de la hauteur et ne doublent pas à la reprise", async () => {
  const { t, save, first, viewer } = await setup();
  const pageInfo = [500, 1500].map((height) => ({ width: 1080, height, alt: "Illustration" }));
  await t.run((ctx) => ctx.db.patch(first, { webtoon: true, pageInfo }));
  const progress = { ...position, publicationId: first, y: 0 };
  const stats = () => t.run((ctx) => ctx.db.query("episodeStats").unique());
  await save(progress);
  expect(await stats()).toMatchObject({ started: 1, halfway: 0, finished: 0 });
  await save({ ...progress, y: 0.4 });
  await save(progress);
  expect(await stats()).toMatchObject({ started: 1, halfway: 1, finished: 0 });
  await save(progress, "alice", true);
  await save(progress, "alice", true);
  viewer.mockResolvedValue({ _id: "bob" });
  await save(progress, "bob", true);
  expect(await stats()).toMatchObject({ started: 2, halfway: 2, finished: 2 });
});
