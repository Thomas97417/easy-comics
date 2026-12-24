import { expect, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { catalogPage } from "../convex/comics/seriesCatalogFilters";
import { syncSeriesCatalog } from "../convex/comics/seriesCatalog";
import { createConvexTest } from "../testing/convex";

const setup = () => createConvexTest({ "./comicSeries.ts": () => import("../convex/comicSeries") });
const base = { ownerId: "a", title: "Test", description: "", likeCount: 0, chapterCount: 1, lastPublishedAt: 1 };
const paginationOpts = { cursor: null, numItems: 12 };
const complete = { status: "Terminée", frequency: "" };

test("les trois statuts, les bornes inclusives et les tags utilisent les chapitres publics dans les six tris", async () => {
  const t = setup();
  const series = await t.run(async ctx => {
    const rows = [];
    for (let i = 0; i < 24; i++) {
      const row = {
        ...base, title: "Album " + i, lastPublishedAt: i + 1, chapterCount: i + 3, privateChapterCount: 2,
        releaseInfo: i % 3 === 0 ? complete : i % 3 === 1 ? { status: "En pause", frequency: "" } : undefined,
        tags: i === 6 ? [] : i === 12 ? ["Action", "Sport"] : ["Action"],
        webtoon: i % 2 === 0 || undefined,
      };
      await ctx.db.insert("series", row);
      rows.push(row);
    }
    await ctx.db.insert("series", { ...base, releaseInfo: complete, privateChapterCount: 1 });
    return rows;
  });
  await t.mutation(internal.comicSeries.backfillCatalog, {});
  const filters = { minChapters: 4, maxChapters: 19, releaseStatus: "Terminée" };
  async function list(args, size = 2) {
    const rows = [];
    let cursor = null;
    do {
      const result = await t.query(api.comicSeries.list, { ...args, paginationOpts: { cursor, numItems: size } });
      rows.push(...result.page);
      cursor = result.isDone ? null : result.continueCursor;
    } while (cursor);
    return rows.map(row => row.chapterCount);
  }
  for (const sort of ["recentes", "anciennes", "chapitres", "suivies", "vues", "titre"]) {
    const asc = sort === "anciennes" || sort === "titre";
    expect(await list({ ...filters, sort })).toEqual(asc ? [4, 7, 10, 13, 16, 19] : [19, 16, 13, 10, 7, 4]);
    expect(await list({ ...filters, sort, tags: ["Action"], excludedTags: ["Sport"], webtoon: true })).toEqual([19]);
    expect(await list({ ...filters, sort, webtoon: false })).toEqual(asc ? [4, 10, 16] : [16, 10, 4]);
  }
  expect(await list({ minChapters: 6, maxChapters: 6 })).toEqual([6]);
  expect(await list({ maxChapters: 5, releaseStatus: "En pause" })).toEqual([5, 2]);
  expect(await list({ minChapters: 21, releaseStatus: "En cours" })).toEqual([24, 21]);
  expect(await list({ minChapters: 25 })).toEqual([]);
  expect(await list({ sort: "chapitres", minChapters: 18, webtoon: false })).toEqual([24, 22, 20, 18]);
  expect(await list({ sort: "chapitres", maxChapters: 5 })).toEqual([5, 4, 3, 2, 1]);
  // Les plus anciennes séries sont les plus courtes. Même après avoir écarté les
  // 14 premières lignes du classement, la page est complète et utilisable.
  const short = await t.query(api.comicSeries.list, { maxChapters: 10, paginationOpts: { cursor: null, numItems: 2 } });
  expect(short.page.map(row => row.chapterCount)).toEqual([10, 9]);
  expect(short.pageStatus).not.toBe("SplitRequired");
  expect(await list({ maxChapters: 10 })).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  expect(await list({})).toHaveLength(series.length);
  for (const invalid of [{ minChapters: 0 }, { minChapters: 4, maxChapters: 3 }, { maxChapters: 1.1 }, { minChapters: -2 }]) {
    await expect(list(invalid)).rejects.toThrow("chapitres");
    await expect(t.query(api.comicSeries.tagCounts, { ...invalid, paginationOpts })).rejects.toThrow("chapitres");
  }
});

test("une série déjà indexée reste filtrable avant la reprise de son statut et du groupe", async () => {
  const t = setup();
  const seriesId = await t.run(async ctx => {
    const id = await ctx.db.insert("series", { ...base, releaseInfo: complete, chapterCount: 5, tags: ["Action"] });
    await syncSeriesCatalog(ctx, id);
    const series = await ctx.db.get(id);
    await ctx.db.patch(series.tagCombination, { releaseStatus: undefined, chapterCount: undefined });
    for (const row of await ctx.db.query("seriesCatalog").collect()) await ctx.db.patch(row._id, { releaseStatus: undefined });
    return id;
  });
  for (const migrate of [false, true]) {
    if (migrate) await t.mutation(internal.comicSeries.backfillCatalog, {});
    for (const releaseStatus of ["Terminée", "En cours"]) {
      const filters = { releaseStatus, minChapters: 5, paginationOpts };
      const list = await t.query(api.comicSeries.list, filters);
      const totals = await t.query(api.comicSeries.tagCounts, filters);
      expect(list.page.map(s => s._id)).toEqual(releaseStatus === "Terminée" ? [seriesId] : []);
      expect(totals.page).toEqual(releaseStatus === "Terminée" ? [{ tag: "Action", count: 1 }] : []);
    }
  }
});

test("1 000 entrées, aucune fiche hors critères lue, même si les seules séries éligibles sont les plus anciennes", async () => {
  const t = setup();
  await t.run(async ctx => {
    for (let i = 0; i < 1000; i++) {
      const chapterCount = i < 2 ? 100 : 2;
      const seriesId = await ctx.db.insert("series", { ...base, chapterCount, lastPublishedAt: i + 1, releaseInfo: complete });
      await ctx.db.insert("seriesCatalog", {
        seriesId, releaseStatus: "Terminée", chapterCount, lastPublishedAt: i + 1, seriesCreatedAt: i,
        viewCount: 0, likeCount: 0, titleKey: "test", titleTieBreak: [-i, -i],
      });
    }
  });
  for (const [filters, expected] of [[{ minChapters: 50 }, 2], [{ minChapters: 150 }, 0], [{ releaseStatus: "En pause" }, 0]]) {
    await t.run(async ctx => {
      let reads = 0;
      const db = { query: ctx.db.query.bind(ctx.db), get: id => { reads++; return ctx.db.get(id); } };
      const result = await catalogPage({ db }, { ...filters, paginationOpts });
      expect(result.isDone).toBe(true);
      expect(result.page.length).toBe(expected);
      expect(reads).toBe(expected);
    });
  }
});
