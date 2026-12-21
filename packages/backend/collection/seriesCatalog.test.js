import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { createConvexTest } from "../testing/convex";

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test("les six tris paginent tout le catalogue public, y compris les ex æquo et les séries sans vues", async () => {
  const t = createConvexTest({ "./comicSeries.ts": () => import("../convex/comicSeries") });
  const series = await t.run(async (ctx) => {
    const ownerId = "author";
    const creatorId = await ctx.db.insert("creators", { userId: ownerId, name: "Camille" });
    const base = { ownerId, creatorId, description: "" };
    await ctx.db.insert("series", { ...base, title: "Brouillon", likeCount: 0, chapterCount: 0 });
    await ctx.db.insert("series", { ...base, title: "Privée", likeCount: 99, chapterCount: 1, privateChapterCount: 1 });
    const entries = [];
    for (let i = 1; i <= 35; i++) {
      const title = i === 35 ? "Eclair 02" : `Éclair ${i}`;
      const viewCount = (36 - i) % 7;
      const chapterCount = 1 + i % 4;
      const likeCount = i % 3;
      const privateChapterCount = i % 2;
      const tags = i % 2 ? ["Humour", "Aventure", "Action", "Shōnen", "Isekai"] : ["Humour"];
      const _id = await ctx.db.insert("series", {
        ...base, title, likeCount, chapterCount: chapterCount + privateChapterCount,
        privateChapterCount, lastPublishedAt: i, tags, webtoon: i % 3 === 0 || undefined,
      });
      if (viewCount) await ctx.db.insert("comicViewCounts", { targetId: _id, count: viewCount });
      entries.push({ _id, title, chapterCount, viewCount, likeCount, tags });
    }
    return entries;
  });

  await t.mutation(internal.comicSeries.backfillCatalog, {});
  const next = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").unique());
  expect(next.args[0].cursor).toBeTruthy();
  await t.mutation(internal.comicSeries.backfillCatalog, next.args[0]);
  await t.mutation(internal.comicSeries.backfillCatalog, next.args[0]);
  const recent = [...series].reverse();
  const expected = {
    recentes: recent,
    anciennes: series,
    vues: [...recent].sort((a, b) => b.viewCount - a.viewCount),
    suivies: [...recent].sort((a, b) => b.likeCount - a.likeCount),
    chapitres: [...recent].sort((a, b) => b.chapterCount - a.chapterCount),
    titre: [...recent].sort((a, b) => a.title.localeCompare(b.title, "fr", { numeric: true, sensitivity: "base" })),
  };
  for (const [sort, order] of Object.entries(expected)) {
    for (const { tags, excludedTags = [] } of [
      { tags: [] }, { tags: ["Aventure"] }, { tags: ["Humour", "Action"] },
      { tags: ["Humour", "Shōnen", "Aventure", "Action", "Isekai"] },
      { tags: [], excludedTags: ["Action"] },
      { tags: ["Humour"], excludedTags: ["Sport", "Isekai"] },
    ]) {
      const filtered = order.filter((entry) => tags.every((tag) => entry.tags.includes(tag))
        && excludedTags.every((tag) => !entry.tags.includes(tag)));
      let cursor = null;
      for (let start = 0; start < filtered.length; start += 12) {
        const result = await t.query(api.comicSeries.list, { sort, tags, excludedTags, paginationOpts: { cursor, numItems: 12 } });
        expect(result.page).toMatchObject(filtered.slice(start, start + 12));
        expect(result.isDone).toBe(start + 12 >= filtered.length);
        cursor = result.continueCursor;
      }
    }
  }
  for (const webtoon of [true, false]) {
    const matches = series.filter((_, i) => i % 2 === 0 && ((i + 1) % 3 === 0) === webtoon);
    const result = [];
    let cursor = null;
    do {
      const { page, continueCursor, isDone } = await t.query(api.comicSeries.list, {
        sort: "anciennes", tags: ["Humour", "Isekai", "Shōnen", "Action"], webtoon,
        paginationOpts: { cursor, numItems: 4 },
      });
      result.push(...page);
      cursor = isDone ? null : continueCursor;
    } while (cursor);
    expect(result).toMatchObject(matches);
    const excluded = await t.query(api.comicSeries.list, {
      excludedTags: ["Action"], webtoon, paginationOpts: { cursor: null, numItems: 20 },
    });
    expect(excluded.page).toMatchObject(series.filter((_, i) => i % 2 === 1 && ((i + 1) % 3 === 0) === webtoon).reverse());
  }
});

test("la reprise du catalogue utilise le genre des anciennes séries, même après plusieurs passages", async () => {
  const t = createConvexTest({ "./comicSeries.ts": () => import("../convex/comicSeries") });
  const seriesId = await t.run((ctx) => ctx.db.insert("series", {
    ownerId: "author", title: "L’orbite", genre: "Science-fiction", description: "",
    chapterCount: 1, likeCount: 0, lastPublishedAt: 1,
  }));
  await t.mutation(internal.comicSeries.backfillCatalog, {});
  await t.mutation(internal.comicSeries.backfillCatalog, {});
  const tags = ["Science-fiction"];
  const result = await t.query(api.comicSeries.list, { tags, paginationOpts: { cursor: null, numItems: 12 } });
  expect(result.page).toMatchObject([{ _id: seriesId, tags }]);
  const excluded = await t.query(api.comicSeries.list, { excludedTags: tags, paginationOpts: { cursor: null, numItems: 12 } });
  expect(excluded.page).toEqual([]);
});

test("les exclusions préservent les séries sans tag et refusent les filtres contradictoires ou inconnus", async () => {
  const t = createConvexTest({ "./comicSeries.ts": () => import("../convex/comicSeries") });
  await t.run(async ctx => {
    for (const [i, tags] of [[], ["Humour"], ["Action"], ["Humour", "Action"]].entries()) {
      await ctx.db.insert("series", {
        ownerId: "author", title: "Série " + i, description: "", tags,
        chapterCount: 1, likeCount: 0, lastPublishedAt: i + 1,
      });
    }
  });
  await t.mutation(internal.comicSeries.backfillCatalog, {});
  const list = (excludedTags, tags) => t.query(api.comicSeries.list, {
    tags, excludedTags, paginationOpts: { cursor: null, numItems: 12 },
  });
  expect((await list(["Action", "Humour"])).page.map(item => item.title)).toEqual(["Série 0"]);
  expect((await list(["Action"], ["Humour"])).page.map(item => item.title)).toEqual(["Série 1"]);
  await expect(list(["Action"], ["Action"])).rejects.toThrow("tags");
  await expect(list(["Inconnu"])).rejects.toThrow("tags");
  await expect(list(["Action", "Action"])).rejects.toThrow("tags");
});
