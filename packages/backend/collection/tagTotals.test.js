import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { syncSeriesCatalog } from "../convex/comics/seriesCatalog";
import { encodeTotals, decodeTotals } from "../convex/comics/tagTotalStorage";
import { seriesTags } from "../series-tags";
import { createConvexTest } from "../testing/convex";

beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

const setup = () => createConvexTest({
  "./comicTags.ts": () => import("../convex/comicTags"),
  "./comics/tagPopularity.ts": () => import("../convex/comics/tagPopularity"),
  "./comicSeries.ts": () => import("../convex/comicSeries"),
});

async function read(t, query) {
  const counts = new Map();
  let cursor = null, documents = 0, bytes = 0;
  do {
    const result = await t.run(async ctx => {
      const result = await ctx.runQuery(query, { paginationOpts: { cursor, numItems: 256 } });
      const { documentsRead, bytesRead } = await ctx.meta.getTransactionMetrics();
      return { ...result, documents: documentsRead.used, bytes: bytesRead.used };
    });
    for (const { tag, count } of result.page) counts.set(tag, (counts.get(tag) ?? 0) + count);
    documents += result.documents;
    bytes += result.bytes;
    cursor = result.isDone ? null : result.continueCursor;
  } while (cursor);
  return { counts, documents, bytes };
}

const base = { ownerId: "a", title: "Test", description: "", likeCount: 0, chapterCount: 1, lastPublishedAt: 1 };
async function legacySeries(ctx, i, tags) {
  const tagCombination = await ctx.db.insert("seriesTagCombinations", {
    tags: [...tags].sort(), count: 1, releaseStatus: "En cours", chapterCount: 1, publicPageCount: i + 1,
  });
  const seriesId = await ctx.db.insert("series", { ...base, tags, tagCombination, publicPageCount: i + 1 });
  await ctx.db.insert("comicViewCounts", { targetId: seriesId, count: 9, weeklyCount: i % 7 + 1, ...(i % 7 === 0 ? { countedTags: tags } : { weeklyTags: tags }) });
  return seriesId;
}

test("1 000 séries actives avec autant de combinaisons, mêmes totaux avant, pendant et après la reprise", async () => {
  const t = setup();
  for (let batch = 0; batch < 10; batch++) {
    await t.run(async ctx => {
      for (let i = batch * 100; i < (batch + 1) * 100; i++) {
        const tags = [0, 7, 61, 93].map(offset => seriesTags[(i + offset) % seriesTags.length]);
        await legacySeries(ctx, i, tags);
      }
    });
  }
  const usage = () => read(t, api.comicSeries.tagCounts);
  const catalog = await usage();
  expect(catalog.documents).toBeGreaterThanOrEqual(1000);
  expect([...catalog.counts.values()].reduce((a, b) => a + b)).toBe(4000);
  await t.run(ctx => ctx.db.insert("tagTotals", { bucket: 1, totals: encodeTotals(new Map([["Action", 99]])) }));
  const migrate = () => t.mutation(internal.comicTags.backfillTotals, {});
  expect(await migrate()).toEqual({ groups: 128, hasMore: true });
  expect(await t.run(async ctx => (await ctx.db.query("tagTotals").collect()).map(row => row.bucket))).toEqual([0]);
  expect((await usage()).counts).toEqual(catalog.counts);
  for (let i = 1; i < 8; i++) await migrate();
  expect(await migrate()).toEqual({ groups: 0, hasMore: false });
  const totals = await usage();
  expect(totals.counts).toEqual(catalog.counts);
  expect(totals.documents).toBe(1);
  expect(totals.bytes).toBeLessThan(catalog.bytes / 50);

  // La reprise des compteurs n’anticipe pas une visite de l’annuaire.
  expect((await read(t, api.comicTags.weekly)).documents).toBe(0);
  const expected = new Map();
  for (let i = 0; i < 1000; i++) {
    for (const offset of [0, 7, 61, 93]) {
      const tag = seriesTags[(i + offset) % seriesTags.length];
      expected.set(tag, (expected.get(tag) ?? 0) + (i % 7 + 1));
    }
  }
  const first = await t.action(api.comicTags.popular, {});
  expect(new Map(first.map(({ tag, count }) => [tag, count]))).toEqual(expected);
  const cached = await read(t, api.comicTags.weekly);
  expect(cached.counts).toEqual(expected);
  expect(cached.documents).toBe(1);
  expect(cached.bytes).toBeLessThan(seriesTags.length * 8 + 160);
  expect((await usage()).counts).toEqual(catalog.counts);
}, 15000);

test("les compteurs compacts conservent les tags, indépendamment de leur ordre", () => {
  const values = new Map([...seriesTags].reverse().map((tag, i) => [tag, 100000 + i]));
  expect(decodeTotals(encodeTotals(values))).toEqual(values);
  // Format persistant de « Action » et sept vues.
  const bytes = new Uint8Array(encodeTotals(new Map([["Action", 7]])));
  expect([...bytes]).toEqual([116, 148, 106, 86, 0, 0, 0, 7]);
  expect(() => encodeTotals(new Map([["Action", -1]]))).toThrow();
});

test("un changement de tags pendant la reprise ne double pas les contributions", async () => {
  const t = setup();
  const seriesId = await t.run(ctx => legacySeries(ctx, 3, ["Sport", "Action"]));
  await t.run(async ctx => {
    await ctx.db.patch(seriesId, { tags: ["Aventure", "Action"] });
    await syncSeriesCatalog(ctx, seriesId);
  });
  const migrate = await t.mutation(internal.comicTags.backfillTotals, {});
  expect(migrate).toEqual({ groups: 0, hasMore: false });
  await t.action(api.comicTags.popular, {});
  expect((await read(t, api.comicTags.weekly)).counts).toEqual(new Map([["Action", 4], ["Aventure", 4]]));
  expect((await read(t, api.comicSeries.tagCounts)).counts).toEqual(new Map([["Action", 1], ["Aventure", 1]]));
});
