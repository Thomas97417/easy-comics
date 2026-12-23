import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { syncSeriesCatalog } from "../convex/comics/seriesCatalog";
import { countSeriesTags, seriesTags } from "../series-tags";
import { createConvexTest } from "../testing/convex";

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

const base = { ownerId: "a", title: "Test", description: "", likeCount: 0, chapterCount: 1, lastPublishedAt: 1 };
const setup = () => createConvexTest({ "./comicSeries.ts": () => import("../convex/comicSeries") });

async function combinations(t) {
  const rows = [];
  let cursor = null;
  do {
    const result = await t.query(api.comicSeries.tagCombinations, { paginationOpts: { cursor, numItems: 256 } });
    rows.push(...result.page);
    cursor = result.isDone ? null : result.continueCursor;
  } while (cursor);
  return rows;
}

test("1 000 séries, 100 combinaisons et des totaux exacts avant, pendant et après la reprise", async () => {
  const t = setup();
  const series = Array.from({ length: 1000 }, (_, i) => {
    const tags = [seriesTags[i % 10], seriesTags[10 + Math.floor(i / 10) % 5]];
    return {
      tags: i % 200 < 100 ? tags : tags.reverse(), webtoon: i % 100 >= 50 || undefined,
      chapterCount: (i % 100) + 3, privateChapterCount: 2,
      releaseInfo: { status: ["En cours", "En pause", "Terminée"][(i % 100) % 3], frequency: "" },
    };
  });
  await t.run(async ctx => {
    for (const data of series) await ctx.db.insert("series", { ...base, ...data });
  });

  const before = await combinations(t);
  expect(before).toHaveLength(1000);
  const migrate = () => t.mutation(internal.comicSeries.backfillTagCombinations, {});
  expect(await migrate()).toEqual({ indexed: 64, hasMore: true });
  expect(await combinations(t)).toEqual(before);
  const next = await t.run(ctx => ctx.db.system.query("_scheduled_functions").unique());
  expect(next.name).toContain("backfillTagCombinations");
  let indexed = 64;
  for (let batch = 1; batch < 16; batch++) indexed += (await migrate()).indexed;
  expect(indexed).toBe(1000);
  expect(await migrate()).toEqual({ indexed: 0, hasMore: false });

  const rows = await combinations(t);
  expect(rows).toHaveLength(100);
  expect(rows.every(row => row.count === 10)).toBe(true);
  for (const filters of [
    {}, { webtoon: false }, { tags: ["Action", "Sport"] }, { excludedTags: ["Sport"] },
    { webtoon: true, tags: ["Sport"], excludedTags: ["Action", "Aventure"] },
    { minChapters: 50, maxChapters: 75, releaseStatus: "Terminée" },
    { releaseStatus: "En pause", minChapters: 40, webtoon: true, excludedTags: ["Action"] },
  ]) {
    const expected = new Map();
    for (const item of series) {
      const chapters = item.chapterCount - item.privateChapterCount;
      if (filters.releaseStatus && item.releaseInfo.status !== filters.releaseStatus) continue;
      if (chapters < filters.minChapters || chapters > filters.maxChapters) continue;
      if (filters.webtoon !== undefined && Boolean(item.webtoon) !== filters.webtoon) continue;
      if (filters.tags?.some(tag => !item.tags.includes(tag))) continue;
      if (filters.excludedTags?.some(tag => item.tags.includes(tag))) continue;
      for (const tag of item.tags) expected.set(tag, (expected.get(tag) ?? 0) + 1);
    }
    expect(countSeriesTags(rows, filters)).toEqual(expected);
    const totals = await t.query(api.comicSeries.tagCounts, { ...filters, paginationOpts: { cursor: null, numItems: 256 } });
    expect(totals.isDone).toBe(true);
    expect(new Map(totals.page.map(({ tag, count }) => [tag, count]))).toEqual(expected);
  }
}, 15000);

test("une modification déplace une seule contribution et supprime les groupes vides", async () => {
  const t = setup();
  const id = await t.run(async ctx => {
    const first = await ctx.db.insert("series", { ...base, tags: ["Sport", "Action"] });
    await ctx.db.insert("series", { ...base, tags: ["Action", "Sport"] });
    await ctx.db.insert("series", { ...base, tags: ["Action", "Action"], webtoon: true });
    await ctx.db.insert("series", { ...base, tags: ["Humour"], privateChapterCount: 1 });
    await ctx.db.insert("series", { ...base, tags: [] });
    return first;
  });
  await t.mutation(internal.comicSeries.backfillCatalog, {});
  const defaults = { releaseStatus: "En cours", chapterCount: 1 };
  const initial = await combinations(t);
  expect(initial).toEqual([{ ...defaults, tags: ["Action", "Sport"], count: 2 }, { ...defaults, tags: ["Action"], webtoon: true, count: 1 }]);
  const update = changes => t.run(async ctx => {
    await ctx.db.patch(id, changes);
    await syncSeriesCatalog(ctx, id);
  });
  const getGroup = () => t.run(async ctx => (await ctx.db.get(id)).tagCombination);
  const group = await getGroup();
  await update({ tags: ["Action", "Sport"], lastPublishedAt: 2 });
  expect(await getGroup()).toBe(group);
  expect(await combinations(t)).toEqual(initial);
  await update({ chapterCount: 2, releaseInfo: { status: "Terminée", frequency: "" } });
  expect(await getGroup()).not.toBe(group);
  expect((await combinations(t)).at(-1)).toEqual({ tags: ["Action", "Sport"], count: 1, releaseStatus: "Terminée", chapterCount: 2 });
  await update({ tags: ["Action"], webtoon: true, privateChapterCount: 1, releaseInfo: undefined });
  expect(await combinations(t)).toEqual([{ ...defaults, tags: ["Action", "Sport"], count: 1 }, { ...defaults, tags: ["Action"], webtoon: true, count: 2 }]);
  await update({ privateChapterCount: 2, lastPublishedAt: undefined });
  expect(await getGroup()).toBeNull();
  await update({ privateChapterCount: 1, lastPublishedAt: 2, tags: ["Fantasy"] });
  expect((await combinations(t)).at(-1)).toEqual({ ...defaults, tags: ["Fantasy"], webtoon: true, count: 1 });
  await update({ tags: [] });
  expect(await combinations(t)).toEqual([{ ...defaults, tags: ["Action", "Sport"], count: 1 }, { ...defaults, tags: ["Action"], webtoon: true, count: 1 }]);
});
