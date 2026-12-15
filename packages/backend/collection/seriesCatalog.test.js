import { afterEach, expect, jest, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { createConvexTest } from "../testing/convex";

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test("les six tris paginent tout le catalogue public, y compris les ex æquo et les séries sans vues", async () => {
  jest.useFakeTimers();
  const t = createConvexTest({ "./comicSeries.ts": () => import("../convex/comicSeries") });
  const series = await t.run(async (ctx) => {
    const ownerId = "author";
    const creatorId = await ctx.db.insert("creators", { userId: ownerId, name: "Camille" });
    const base = { ownerId, creatorId, description: "" };
    await ctx.db.insert("series", { ...base, title: "Brouillon", likeCount: 0, chapterCount: 0 });
    await ctx.db.insert("series", { ...base, title: "Privée", likeCount: 99, chapterCount: 1, privateChapterCount: 1 });
    const entries = [];
    for (let i = 1; i <= 35; i++) {
      const title = i === 35 ? "Episode 02" : `Épisode ${i}`;
      const viewCount = (36 - i) % 7;
      const chapterCount = 1 + i % 4;
      const likeCount = i % 3;
      const privateChapterCount = i % 2;
      const _id = await ctx.db.insert("series", {
        ...base, title, likeCount, chapterCount: chapterCount + privateChapterCount,
        privateChapterCount, lastPublishedAt: i,
      });
      if (viewCount) await ctx.db.insert("comicViewCounts", { targetId: _id, count: viewCount });
      entries.push({ _id, title, chapterCount, viewCount, likeCount });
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
    let cursor = null;
    for (let start = 0; start < order.length; start += 12) {
      const result = await t.query(api.comicSeries.list, { sort, paginationOpts: { cursor, numItems: 12 } });
      expect(result.page).toMatchObject(order.slice(start, start + 12));
      expect(result.isDone).toBe(start + 12 >= order.length);
      cursor = result.continueCursor;
    }
  }
});
