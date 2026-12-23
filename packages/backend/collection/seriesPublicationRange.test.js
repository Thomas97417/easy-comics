import { expect, test } from "bun:test";
import { catalogPage } from "../convex/comics/seriesCatalogFilters";
import { createConvexTest } from "../testing/convex";

const setup = () => createConvexTest({ "./comicSeries.ts": () => import("../convex/comicSeries") });

async function add(ctx, i, chapterCount, lastPublishedAt = i + 1, webtoon = undefined) {
  const publicPageCount = webtoon ? undefined : chapterCount * 8;
  const seriesId = await ctx.db.insert("series", {
    ownerId: "a", title: "Test", description: "", likeCount: 0, chapterCount, lastPublishedAt, webtoon, publicPageCount,
    releaseInfo: { status: "Terminée", frequency: "" },
  });
  const row = {
    seriesId, releaseStatus: "Terminée", chapterCount, lastPublishedAt, seriesCreatedAt: i, webtoon, publicPageCount,
    viewCount: 0, likeCount: 0, titleKey: "test", titleTieBreak: [-lastPublishedAt, -i],
  };
  await ctx.db.insert("seriesCatalog", row);
  return row;
}

function read(t, filters, sort = "recentes", numItems = 12, cursor = null, endCursor = null) {
  return t.run(async ctx => {
    const result = await catalogPage(ctx, { ...filters, paginationOpts: { cursor, endCursor, numItems } }, sort);
    const { documentsRead, databaseQueries } = await ctx.meta.getTransactionMetrics();
    return {
      ...result, page: result.page.map(item => item.series._id),
      reads: documentsRead.used, queries: databaseQueries.used,
    };
  });
}

test("1 000 séries, quatre résultats en fin de classement ne lisent que quatre lignes et quatre fiches", async () => {
  const t = setup();
  const ids = await t.run(async ctx => {
    const ids = [];
    for (let i = 0; i < 1000; i++) {
      const row = await add(ctx, i, i < 4 ? 100 : i < 40 ? 80 : i < 300 ? 50 : 2);
      ids.push(row.seriesId);
    }
    return ids;
  });
  const four = await read(t, { minChapters: 100 });
  expect(four.page).toEqual(ids.slice(0, 4).reverse());
  expect(four.isDone).toBe(true);
  expect(four.reads).toBe(8);
  expect(four.queries).toBe(5);

  // Le critère sélectif peut être celui des pages ou celui des chapitres.
  for (const [filters, expectedReads] of [
    [{ minPages: 800 }, 8],
    [{ minPages: 10, minChapters: 100 }, 12],
    [{ minPages: 800, minChapters: 2 }, 13],
    [{ minPages: 800, maxPages: 800, maxChapters: 100 }, 13],
  ]) {
    const combined = await read(t, filters);
    expect(combined.page).toEqual(four.page);
    expect(combined.isDone).toBe(true);
    expect(combined.reads).toBe(expectedReads);
  }

  // La une n'affiche que trois cartes. La quatrième reste accessible avec le curseur.
  const highlights = await read(t, { minChapters: 100 }, "recentes", 3);
  expect(highlights.page).toEqual(four.page.slice(0, 3));
  expect(highlights.reads).toBe(7);
  const rest = await read(t, { minChapters: 100 }, "recentes", 3, highlights.continueCursor);
  expect(rest.page).toEqual([ids[0]]);
  expect(rest.reads).toBeLessThan(12);

  for (const [minChapters, count] of [[80, 40], [50, 300]]) {
    const result = await read(t, { minChapters });
    expect(result.page).toEqual(ids.slice(count - 12, count).reverse());
    expect(result.reads).toBeLessThan(50);
    expect(result.pageStatus).not.toBe("SplitRequired");
  }
  for (const filters of [{ minChapters: 80, minPages: 10 }, { minChapters: 2, minPages: 640 }]) {
    const combined = await read(t, filters);
    expect(combined.page).toEqual(ids.slice(28, 40).reverse());
    expect(combined.reads).toBeLessThan(75);
  }

  // Pour une plage très large, le classement remplit la page sans charger tous les candidats.
  const dense = await read(t, { maxChapters: 200 });
  expect(dense.page).toEqual(ids.slice(-12).reverse());
  expect(dense.reads).toBeLessThan(32);
});

test("une plage aux longueurs toutes différentes garde un coût proportionnel aux candidats rares", async () => {
  const t = setup();
  const ids = await t.run(async ctx => {
    const ids = [];
    for (let i = 0; i < 1000; i++) {
      const row = await add(ctx, i, i < 50 ? 50 + (i * 13) % 50 : 2);
      ids.push(row.seriesId);
    }
    return ids;
  });
  const result = await read(t, { minChapters: 50 });
  expect(result.page).toEqual(ids.slice(38, 50).reverse());
  expect(result.reads).toBeLessThan(115);
  expect(result.queries).toBeLessThan(18);
});

test("dates ex æquo, groupes aux deux bornes et changement de parcours en pleine page", async () => {
  const t = setup();
  const rows = await t.run(async ctx => {
    const rows = [];
    for (let i = 0; i < 140; i++) {
      const length = i < 48 ? 5 + i % 8 : i === 60 ? 13 : 1;
      const date = i % 13 === 1 ? 600 : Math.floor(i / 6);
      rows.push(await add(ctx, i, length, date, i % 3 === 0 || undefined));
    }
    return rows;
  });
  rows.sort((a, b) => a.lastPublishedAt - b.lastPublishedAt || a.seriesCreatedAt - b.seriesCreatedAt);
  for (const sort of ["recentes", "anciennes"]) {
    for (const filters of [
      { minChapters: 5, maxChapters: 13 }, { minChapters: 5, maxChapters: 12, webtoon: false },
      { minChapters: 7, maxChapters: 10, releaseStatus: "Terminée", webtoon: true },
      { minChapters: 5, maxChapters: 11, minPages: 56, maxPages: 80, releaseStatus: "Terminée" },
      { minChapters: 5, maxChapters: 13, minPages: 72, maxPages: 72 },
    ]) {
      const expected = rows.filter(row => row.chapterCount >= filters.minChapters && row.chapterCount <= filters.maxChapters
        && (filters.minPages === undefined || row.publicPageCount >= filters.minPages)
        && (filters.maxPages === undefined || row.publicPageCount <= filters.maxPages)
        && (filters.webtoon === undefined || !!row.webtoon === filters.webtoon)).map(row => row.seriesId);
      if (sort === "recentes") expected.reverse();
      const ids = [];
      let cursor = null;
      do {
        const part = await read(t, filters, sort, 7, cursor);
        ids.push(...part.page);
        if (!part.isDone) {
          const bounded = await read(t, filters, sort, 3, cursor, part.continueCursor);
          expect(bounded.page).toEqual(part.page);
          expect(part.continueCursor).not.toBe(cursor);
        }
        cursor = part.isDone ? null : part.continueCursor;
        expect(ids.length).toBeLessThanOrEqual(expected.length);
      } while (cursor);
      expect(ids).toEqual(expected);
    }
  }
});
