import { afterEach, beforeEach, expect, jest, mock, spyOn, test } from "bun:test";
import { createConvexTest } from "../testing/convex";
import { api, internal } from "../convex/_generated/api";
import { internalAction } from "../convex/_generated/server";
import { authComponent } from "../convex/auth";

const publish = internal.comics.publishing.publish;
const migrate = internal.comics.migrateSeries.linkStandaloneChapters;
const recordView = api.comicViews.record;
const author = { ownerId: "author", name: "Camille" };

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  mock.restore();
});

function setup() {
  return createConvexTest({
    "./comics/publishing.ts": () => import("../convex/comics/publishing"),
    // Ces brouillons contiennent uniquement le titre en texte brut.
    "./comics/thumbnailWorker.ts": async () => ({ generate: internalAction(async () => false) }),
    "./comics/migrateSeries.ts": () => import("../convex/comics/migrateSeries"),
    "./comicCreations.ts": () => import("../convex/comicCreations"),
    "./comicInteractions.ts": () => import("../convex/comicInteractions"),
    "./comicNotifications.ts": () => import("../convex/comicNotifications"),
    "./comicProjects.ts": () => import("../convex/comicProjects"),
    "./comicPublications.ts": () => import("../convex/comicPublications"),
    "./comicSearch.ts": () => import("../convex/comicSearch"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
    "./comicViews.ts": () => import("../convex/comicViews"),
  });
}

async function chapterDraft(t, title) {
  return t.run(async (ctx) => {
    const file = await ctx.storage.store(new Blob([title]));
    const projectId = await ctx.db.insert("comicProjects", {
      ownerId: author.ownerId, draftKey: title, title, pageCount: 1,
      original: file, revision: 1, updatedAt: 0,
    });
    return { ...author, projectId, revision: 1, description: "Résumé", pages: [file] };
  });
}

test("la publication crée un chapitre 1 ou ajoute à une série, et le fil mélange les séries par date", async () => {
  const t = setup();
  const publishChapter = (input) => {
    jest.advanceTimersByTime(1);
    return t.mutation(publish, input);
  };
  const initial = { ...await chapterDraft(t, "Le début"), seriesTitle: "Les aventures" };
  const first = await publishChapter(initial);
  const firstChapter = await t.run((ctx) => ctx.db.get(first.publicationId));
  expect(firstChapter.chapter).toBe(1);
  expect(await publishChapter(initial)).toEqual({ publicationId: first.publicationId, usedUpload: false });

  const other = await publishChapter(await chapterDraft(t, "Une autre histoire"));
  const next = await publishChapter({ ...await chapterDraft(t, "Le retour"), seriesId: firstChapter.seriesId });
  const latest = await t.query(api.comicPublications.list, { paginationOpts: { cursor: null, numItems: 2 } });
  expect(latest.page.map(({ _id, series }) => [_id, series.title, series.chapter])).toEqual([
    [next.publicationId, "Les aventures", 2],
    [other.publicationId, "Une autre histoire", 1],
  ]);
  const earlier = await t.query(api.comicPublications.list, { paginationOpts: { cursor: latest.continueCursor, numItems: 2 } });
  expect(earlier.page.map(({ _id }) => _id)).toEqual([first.publicationId]);
  const { page: series } = await t.query(api.comicSeries.list, { paginationOpts: { cursor: null, numItems: 10 } });
  expect(series.map(({ title, chapterCount }) => [title, chapterCount])).toEqual([["Les aventures", 2], ["Une autre histoire", 1]]);
  expect(series.map(({ viewCount }) => viewCount)).toEqual([0, 0]);
  const ranked = await t.query(api.comicSeries.list, { sort: "chapitres", paginationOpts: { cursor: null, numItems: 10 } });
  expect(ranked.page).toEqual(series);
});

test("la recherche suit les chapitres publics d’un créateur entre plusieurs séries", async () => {
  const t = setup();
  spyOn(authComponent, "safeGetAuthUser").mockResolvedValue({ _id: author.ownerId, name: author.name });
  const search = (text) => t.query(api.comicSearch.suggestions, { text });
  const toggle = (draft, published) => t.mutation(api.comicProjects.setPublished, { projectId: draft.projectId, published });
  const series = await t.mutation(api.comicSeries.create, { title: "Éclipse", description: "" });
  expect((await search("eclipse")).series).toEqual([]);
  const first = await chapterDraft(t, "La lune");
  await t.mutation(publish, { ...first, seriesId: series._id });
  const second = await chapterDraft(t, "Le soleil");
  await t.mutation(publish, { ...second, seriesTitle: "Aurore" });
  expect((await search("camille")).creators[0].chapter).toBe("Le soleil");

  await toggle(second, false);
  expect((await search("aurore")).series).toEqual([]);
  expect((await search("eclipse")).series).toHaveLength(1);
  expect((await search("camille")).creators[0].chapter).toBe("La lune");
  await toggle(first, false);
  expect((await search("camille")).creators).toEqual([]);
  await toggle(second, true);
  await toggle(first, true);
  expect((await search("aurore")).series).toHaveLength(1);
  expect((await search("camille")).creators[0].chapter).toBe("Le soleil");
});

test("les derniers chapitres gardent le plus grand numéro public de chaque série entre les pages", async () => {
  const t = setup();
  const first = await t.mutation(publish, { ...await chapterDraft(t, "Le début"), seriesTitle: "Les aventures" });
  const { series } = await t.query(api.comicPublications.get, { publicationId: first.publicationId });
  const seriesId = series._id;
  jest.advanceTimersByTime(1);
  await t.mutation(publish, { ...await chapterDraft(t, "Le retour"), seriesId });
  const standalone = await t.run(async (ctx) => {
    const publication = await ctx.db.get(first.publicationId);
    return ctx.db.insert("publications", {
      creatorId: publication.creatorId, title: "Récit indépendant", description: "",
      pages: publication.pages, likeCount: 0, commentCount: 0,
    });
  });
  jest.advanceTimersByTime(1);
  const third = await t.mutation(publish, { ...await chapterDraft(t, "Le départ"), seriesId });
  const fourth = await t.mutation(publish, { ...await chapterDraft(t, "La fin"), seriesId });

  const listLatest = (cursor = null) => t.query(api.comicPublications.latestBySeries, { paginationOpts: { cursor, numItems: 2 } });
  const latest = await listLatest();
  expect(latest.page).toMatchObject([{ _id: fourth.publicationId, series: { title: "Les aventures", chapter: 4 } }]);
  const older = await listLatest(latest.continueCursor);
  expect(older.page).toMatchObject([{ _id: standalone, series: null }]);
  expect((await listLatest(older.continueCursor)).page).toEqual([]);

  await t.run((ctx) => ctx.db.patch(fourth.publicationId, { isPrivate: true }));
  expect((await listLatest()).page).toMatchObject([
    { _id: third.publicationId, series: { title: "Les aventures", chapter: 3 } },
    { _id: standalone, series: null },
  ]);
});

test("mettre un chapitre en privé retire ses accès publics et conserve sa publication pour la remise en ligne", async () => {
  const t = setup();
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject, name: identity.name };
  });
  const owner = t.withIdentity({ subject: author.ownerId, name: author.name });
  const reader = t.withIdentity({ subject: "reader", name: "Thomas" });
  const paginationOpts = { cursor: null, numItems: 12 };
  const firstDraft = await chapterDraft(t, "Le début");
  const { publicationId } = await t.mutation(publish, firstDraft);
  const original = await t.query(api.comicPublications.get, { publicationId });
  const creatorId = original.creator._id;
  const seriesId = original.series._id;
  jest.advanceTimersByTime(1);
  const secondDraft = await chapterDraft(t, "La suite");
  const second = await t.mutation(publish, { ...secondDraft, seriesId });
  const changeVisibility = (projectId, published) => owner.mutation(api.comicProjects.setPublished, { projectId, published });

  await reader.mutation(api.comicInteractions.comment, { publicationId, body: "Bien joué !" });
  await reader.mutation(api.comicInteractions.likePublication, { publicationId, liked: true });
  await t.mutation(recordView, { publicationId, visitorKey: "a".repeat(64) });
  await t.run((ctx) => ctx.db.insert("comicNotifications", { recipientId: "reader", publicationId, publishedAt: original.publishedAt, read: false }));
  await expect(reader.mutation(api.comicProjects.setPublished, { projectId: firstDraft.projectId, published: false })).rejects.toThrow("introuvable");
  await changeVisibility(firstDraft.projectId, false);
  await changeVisibility(firstDraft.projectId, false);
  await t.mutation(recordView, { publicationId, visitorKey: "b".repeat(64) });

  expect(await t.query(api.comicPublications.get, { publicationId })).toBeNull();
  expect((await t.query(api.comicPublications.list, { paginationOpts })).page.map((entry) => entry._id)).toEqual([second.publicationId]);
  expect((await t.query(api.comicPublications.listByCreator, { creatorId, paginationOpts })).page.map((entry) => entry._id)).toEqual([second.publicationId]);
  const secondChapter = await t.query(api.comicPublications.get, { publicationId: second.publicationId });
  expect(secondChapter.previousChapter).toBeNull();
  expect(await t.query(api.comicSeries.get, { seriesId })).toMatchObject({ chapterCount: 1, cover: secondChapter.cover });
  expect((await t.query(api.comicSeries.chapters, { seriesId, paginationOpts })).page[0].series.chapter).toBe(2);
  expect((await t.query(api.comicInteractions.listComments, { publicationId, paginationOpts })).page).toEqual([]);
  await expect(reader.mutation(api.comicInteractions.comment, { publicationId, body: "Encore" })).rejects.toThrow("introuvable");
  await expect(reader.mutation(api.comicInteractions.likePublication, { publicationId, liked: false })).rejects.toThrow("introuvable");
  expect((await reader.query(api.comicNotifications.listMine, { paginationOpts })).page).toEqual([]);
  expect(await reader.query(api.comicNotifications.hasUnread, {})).toBe(false);
  expect((await owner.query(api.comicProjects.listMine, { visibility: "private", paginationOpts })).page).toMatchObject([
    { _id: firstDraft.projectId, publicationId, publicationIsPrivate: true },
  ]);
  expect((await owner.query(api.comicCreations.countMine, {})).projects).toEqual({ all: 2, public: 1, private: 1 });
  expect(await t.mutation(publish, firstDraft)).toMatchObject({ status: 409 });

  await changeVisibility(secondDraft.projectId, false);
  expect(await t.query(api.comicSeries.get, { seriesId })).toBeNull();
  expect((await t.query(api.comicSeries.listByCreator, { creatorId, paginationOpts })).page).toEqual([]);
  expect((await t.query(api.comicSeries.list, { paginationOpts })).page).toEqual([]);
  expect((await t.query(api.comicSeries.list, { paginationOpts, sort: "vues" })).page).toEqual([]);

  jest.advanceTimersByTime(1);
  const third = await t.mutation(publish, { ...await chapterDraft(t, "La fin"), seriesId });
  expect((await t.query(api.comicPublications.get, { publicationId: third.publicationId })).series.chapter).toBe(3);
  await changeVisibility(firstDraft.projectId, true);
  await changeVisibility(firstDraft.projectId, true);
  const restored = await reader.query(api.comicPublications.get, { publicationId });
  expect(restored).toMatchObject({
    _id: publicationId, publishedAt: original.publishedAt, series: { chapter: 1 },
    nextChapter: { _id: third.publicationId }, likeCount: 1, commentCount: 1, viewCount: 1,
  });
  expect(await t.query(api.comicSeries.get, { seriesId })).toMatchObject({ chapterCount: 2, cover: original.cover, viewCount: 1 });
  expect((await t.query(api.comicSeries.list, { paginationOpts, sort: "chapitres" })).page)
    .toMatchObject([{ _id: seriesId, chapterCount: 2, viewCount: 1 }]);
  expect((await t.query(api.comicInteractions.listComments, { publicationId, paginationOpts })).page[0].body).toBe("Bien joué !");
  expect((await owner.query(api.comicCreations.countMine, {})).projects).toEqual({ all: 3, public: 2, private: 1 });
});

test("la migration rattache les anciennes BD par lots sans modifier leurs dates ni les dupliquer", async () => {
  const t = setup();
  const legacy = await t.run(async (ctx) => {
    const creatorId = await ctx.db.insert("creators", { userId: author.ownerId, name: author.name });
    const cover = await ctx.storage.store(new Blob(["couverture"]));
    const ids = [];
    for (let index = 0; index < 33; index++) {
      ids.push(await ctx.db.insert("publications", {
        creatorId, title: `Récit ${index}`, slug: `recit-${index}`, description: "Résumé",
        pages: [cover], likeCount: 5, commentCount: 0,
      }));
    }
    await ctx.db.insert("series", {
      ownerId: author.ownerId, title: "Série existante", slug: "recit-0", description: "", chapterCount: 0, likeCount: 0,
    });
    return { ids, creatorId, cover };
  });

  await t.mutation(recordView, { publicationId: legacy.ids[0], visitorKey: "a".repeat(64) });
  expect(await t.mutation(migrate, {})).toEqual({ linked: 32, hasMore: true });
  expect(await t.mutation(migrate, {})).toEqual({ linked: 1, hasMore: false });
  expect(await t.mutation(migrate, {})).toEqual({ linked: 0, hasMore: false });
  const [chapter, album] = await t.run(async (ctx) => {
    const chapter = await ctx.db.get(legacy.ids[0]);
    return [chapter, await ctx.db.get(chapter.seriesId)];
  });
  expect(chapter).toMatchObject({ _id: legacy.ids[0], slug: "recit-0", chapter: 1, likeCount: 5 });
  expect(album).toMatchObject({
    ownerId: author.ownerId, creatorId: legacy.creatorId, title: "Récit 0", chapterCount: 1,
    cover: legacy.cover, lastPublishedAt: chapter._creationTime, isSearchable: true,
  });
  expect(await t.run((ctx) => ctx.db.get(legacy.creatorId))).toMatchObject({
    isSearchable: true, latestPublicChapterTitle: "Récit 32",
  });
  expect(album.slug).toBeUndefined();
  expect(await t.query(api.comicSeries.get, { seriesId: album._id })).toMatchObject({ viewCount: 1 });
  const { page } = await t.query(api.comicSeries.listByCreator, { creatorId: legacy.creatorId, paginationOpts: { cursor: null, numItems: 50 } });
  expect(page.map((item) => item.title)).toEqual(Array.from({ length: 33 }, (_, index) => `Récit ${32 - index}`));
});

test("les vues d’un chapitre sont dédupliquées sur 24 heures et s’ajoutent au compteur de sa série", async () => {
  const t = setup();
  const { publicationId } = await t.mutation(publish, await chapterDraft(t, "Le début"));
  const firstChapter = await t.query(api.comicPublications.get, { publicationId });
  const seriesId = firstChapter.series._id;
  const { publicationId: secondChapterId } = await t.mutation(publish, { ...await chapterDraft(t, "La suite"), seriesId });
  expect(firstChapter.viewCount).toBe(0);

  const firstViewAt = Date.now() + 1;
  const dayMs = 24 * 60 * 60 * 1000;
  const visitorKey = "a".repeat(64);
  const view = { publicationId, visitorKey };
  jest.setSystemTime(firstViewAt);
  await Promise.all([t.mutation(recordView, view), t.mutation(recordView, view)]);
  await t.mutation(recordView, { publicationId, visitorKey: `${visitorKey}\n` });
  await t.mutation(recordView, { publicationId: secondChapterId, visitorKey });
  await t.mutation(recordView, { publicationId, visitorKey: "b".repeat(64) });

  jest.setSystemTime(firstViewAt + dayMs - 1);
  await t.mutation(recordView, view);
  expect(await t.query(api.comicPublications.get, { publicationId })).toMatchObject({ viewCount: 2 });
  expect(await t.query(api.comicSeries.get, { seriesId })).toMatchObject({ viewCount: 3 });

  jest.setSystemTime(firstViewAt + dayMs + 1);
  await t.mutation(recordView, view);
  await t.mutation(internal.comicViews.clearExpired, {});
  expect(await t.query(api.comicPublications.get, { publicationId })).toMatchObject({ viewCount: 3 });
  expect(await t.query(api.comicPublications.get, { publicationId: secondChapterId })).toMatchObject({ viewCount: 1 });
  expect(await t.query(api.comicSeries.get, { seriesId })).toMatchObject({ viewCount: 4 });
  const { page } = await t.query(api.comicSeries.list, { paginationOpts: { cursor: null, numItems: 12 } });
  expect(page).toMatchObject([{ _id: seriesId, chapterCount: 2, viewCount: 4, likeCount: 0 }]);
  const ranked = await t.query(api.comicSeries.list, { sort: "vues", paginationOpts: { cursor: null, numItems: 12 } });
  expect(ranked.page).toEqual(page);
  const recent = await t.run((ctx) => ctx.db.query("recentChapterViews").collect());
  expect(recent).toMatchObject([view]);
});
