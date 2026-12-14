import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { convexTest } from "convex-test";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";

const publish = internal.comics.publishing.publish;
const migrate = internal.comics.migrateSeries.linkStandaloneChapters;
const author = { ownerId: "author", name: "Camille" };

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

function setup() {
  return convexTest(schema, {
    "./_generated/api.js": () => import("../convex/_generated/api"),
    "./comics/publishing.ts": () => import("../convex/comics/publishing"),
    "./comics/migrateSeries.ts": () => import("../convex/comics/migrateSeries"),
    "./comicNotifications.ts": () => import("../convex/comicNotifications"),
    "./comicPublications.ts": () => import("../convex/comicPublications"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
  });
}

test("la publication crée un chapitre 1 ou ajoute à une série, et le fil mélange les séries par date", async () => {
  const t = setup();
  const publishChapter = (input) => {
    jest.advanceTimersByTime(1);
    return t.mutation(publish, input);
  };
  const args = (title) => t.run(async (ctx) => {
    const file = await ctx.storage.store(new Blob([title]));
    const projectId = await ctx.db.insert("comicProjects", {
      ownerId: author.ownerId, draftKey: title, title, pageCount: 1,
      original: file, revision: 1, updatedAt: 0,
    });
    return { ...author, projectId, revision: 1, description: "Résumé", pages: [file] };
  });

  const initial = { ...await args("Le début"), seriesTitle: "Les aventures" };
  const first = await publishChapter(initial);
  const firstChapter = await t.run((ctx) => ctx.db.get(first.publicationId));
  expect(firstChapter.chapter).toBe(1);
  expect(await publishChapter(initial)).toEqual({ publicationId: first.publicationId, usedUpload: false });

  const other = await publishChapter(await args("Une autre histoire"));
  const next = await publishChapter({ ...await args("Le retour"), seriesId: firstChapter.seriesId });
  const latest = await t.query(api.comicPublications.list, { paginationOpts: { cursor: null, numItems: 2 } });
  expect(latest.page.map(({ _id, series }) => [_id, series.title, series.chapter])).toEqual([
    [next.publicationId, "Les aventures", 2],
    [other.publicationId, "Une autre histoire", 1],
  ]);
  const earlier = await t.query(api.comicPublications.list, { paginationOpts: { cursor: latest.continueCursor, numItems: 2 } });
  expect(earlier.page.map(({ _id }) => _id)).toEqual([first.publicationId]);
  const { page: series } = await t.query(api.comicSeries.list, { paginationOpts: { cursor: null, numItems: 10 } });
  expect(series.map(({ title, chapterCount }) => [title, chapterCount])).toEqual([["Les aventures", 2], ["Une autre histoire", 1]]);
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
    cover: legacy.cover, lastPublishedAt: chapter._creationTime,
  });
  expect(album.slug).toBeUndefined();
  const { page } = await t.query(api.comicSeries.listByCreator, { creatorId: legacy.creatorId, paginationOpts: { cursor: null, numItems: 50 } });
  expect(page.map((item) => item.title)).toEqual(Array.from({ length: 33 }, (_, index) => `Récit ${32 - index}`));
});
