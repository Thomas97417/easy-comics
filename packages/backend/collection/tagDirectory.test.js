import { afterEach, beforeEach, expect, jest, spyOn, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { syncSeriesCatalog } from "../convex/comics/seriesCatalog";
import { setChapterPublished } from "../convex/comics/visibility";
import { createConvexTest } from "../testing/convex";
import { seedFile } from "../testing/objects";

beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

const sixHours = 6 * 3_600_000;
const paginationOpts = { cursor: null, numItems: 12 };
const setup = () => createConvexTest({
  "./comicTags.ts": () => import("../convex/comicTags"),
  "./comics/tagPopularity.ts": () => import("../convex/comics/tagPopularity"),
  "./comicViews.ts": () => import("../convex/comicViews"),
  "./comicSeries.ts": () => import("../convex/comicSeries"),
});

async function create(t) {
  return t.run(async ctx => {
    const creatorId = await ctx.db.insert("creators", { userId: "a", name: "Anne" });
    const page = await seedFile(ctx, new Blob(["A"]));
    const seriesId = await ctx.db.insert("series", {
      ownerId: "a", creatorId, title: "Test", description: "", tags: ["Shōnen", "Action"],
      chapterCount: 2, likeCount: 0, lastPublishedAt: Date.now(),
    });
    const chapter = (number, count) => ctx.db.insert("publications", {
      seriesId, creatorId, chapter: number, title: "Test", description: "", likeCount: 0, commentCount: 0,
      pages: Array(count).fill(page),
    });
    const first = await chapter(1, 5);
    const second = await chapter(2, 6);
    await ctx.db.insert("comicViewCounts", { targetId: first, count: 18, weeklyCount: 2 });
    await ctx.db.insert("comicViewCounts", { targetId: seriesId, count: 18 });
    return { first, second, seriesId };
  });
}

test("les pages et les lectures suivent la reprise, les changements de tags, la visibilité et l’expiration", async () => {
  const t = setup();
  const { first, second, seriesId } = await create(t);
  const weekly = async () => {
    jest.setSystemTime(Date.now() + sixHours);
    return Object.fromEntries((await t.action(api.comicTags.popular, {})).map(r => [r.tag, r.count]));
  };
  const list = async filters => (await t.query(api.comicSeries.list, { ...filters, paginationOpts })).page.map(r => r.publicPageCount);
  const visibility = (id, value) => t.run(async ctx => {
    await setChapterPublished(ctx, await ctx.db.get(id), value);
    await syncSeriesCatalog(ctx, seriesId);
  });
  expect(await t.mutation(internal.comicTags.backfill, {})).toEqual({ series: 1, hasMore: false });
  expect(await t.mutation(internal.comicTags.backfill, {})).toEqual({ series: 0, hasMore: false });
  expect(await weekly()).toEqual({ Action: 2, Shōnen: 2 });
  for (const sort of ["recentes", "anciennes", "chapitres", "titre", "vues", "suivies"]) {
    expect(await list({ minPages: 11, maxPages: 11, sort })).toEqual([11]);
    expect(await list({ maxPages: 10, sort })).toEqual([]);
  }
  expect(await list({ webtoon: true, minPages: 1 })).toEqual([]);
  expect(await list({ maxPages: 12, minChapters: 3 })).toEqual([]);
  await expect(list({ minPages: 12, maxPages: 10 })).rejects.toThrow("pages");
  await expect(list({ minPages: 1.5 })).rejects.toThrow("pages");
  const view = { publicationId: second, visitorKey: "a".repeat(64) };
  await t.mutation(api.comicViews.record, view);
  await t.mutation(api.comicViews.record, view);
  expect(await weekly()).toEqual({ Action: 3, Shōnen: 3 });
  await visibility(first, false);
  expect(await weekly()).toEqual({ Action: 1, Shōnen: 1 });
  expect(await list({ minPages: 5 })).toEqual([6]);
  expect((await t.query(api.comicSeries.tagCounts, { paginationOpts, minPages: 7 })).page).toEqual([]);
  await t.run(async ctx => {
    await ctx.db.patch(seriesId, { tags: ["Isekai"] });
    await syncSeriesCatalog(ctx, seriesId);
  });
  expect(await weekly()).toEqual({ Isekai: 1 });
  await t.mutation(internal.comicViews.expireWeeklyView, { publicationId: first });
  await visibility(first, true);
  expect(await weekly()).toEqual({ Isekai: 2 });
  expect(await list({ tags: ["Isekai"], minPages: 10, releaseStatus: "En cours" })).toEqual([11]);
  await t.mutation(internal.comicViews.expireWeeklyView, { publicationId: second });
  expect(await weekly()).toEqual({ Isekai: 1 });
  await visibility(first, false);
  expect(await weekly()).toEqual({});
});

test("les deux ordres conservent les pages publiques cumulées et ignorent les séquences des webtoons", async () => {
  const t = setup();
  await t.run(async ctx => {
    for (let i = 0; i < 80; i++) {
      const webtoon = i % 4 === 0 || undefined;
      const id = await ctx.db.insert("series", {
        ownerId: "a", title: String(i), description: "", tags: ["Sport"], chapterCount: i % 3 + 1,
        publicPageCount: webtoon ? undefined : i < 18 ? 50 : 2, webtoon, likeCount: 0, lastPublishedAt: i + 1,
      });
      await syncSeriesCatalog(ctx, id);
    }
  });
  for (const sort of ["anciennes", "recentes"]) {
    const titles = [];
    let cursor = null;
    do {
      const result = await t.query(api.comicSeries.list, {
        minPages: 50, minChapters: 2, sort, tags: ["Sport"], paginationOpts: { cursor, numItems: 3 },
      });
      titles.push(...result.page.map(item => +item.title));
      cursor = result.isDone ? null : result.continueCursor;
    } while (cursor);
    const expected = Array.from({ length: 18 }, (_, i) => i).filter(i => i % 4 && i % 3);
    expect(titles).toEqual(sort === "anciennes" ? expected : expected.reverse());
  }
});

test("le cache partagé dure six heures et seule la première visite après expiration relance le calcul", async () => {
  const t = setup();
  const { first, second, seriesId } = await create(t);
  const snapshot = () => t.run(ctx => ctx.db.query("weeklyTagCache").unique());
  const usage = () => t.run(ctx => ctx.db.query("tagTotals").collect());
  const visit = async () => Object.fromEntries((await t.action(api.comicTags.popular, {})).map(({ tag, count }) => [tag, count]));
  await t.mutation(internal.comicTags.backfill, {});
  const counterId = await t.run(async ctx => {
    const row = await ctx.db.query("comicViewCounts").withIndex("by_target", q => q.eq("targetId", seriesId)).unique();
    await ctx.db.patch(row._id, { countedTags: row.weeklyTags, weeklyTags: undefined });
    return row._id;
  });
  const initial = await usage();
  expect(initial.map(x => x.bucket)).toEqual([0]);
  expect(await snapshot()).toBeNull();
  const start = Date.now();
  expect(await visit()).toEqual({ Action: 2, Shōnen: 2 });
  const saved = await snapshot();
  expect(saved.expiresAt).toBe(start + sixHours);

  await t.mutation(api.comicViews.record, { publicationId: second, visitorKey: "b".repeat(64) });
  await t.mutation(api.comicViews.record, { publicationId: second, visitorKey: "c".repeat(64) });
  await t.mutation(internal.comicViews.expireWeeklyView, { publicationId: first });
  const active = await t.run(ctx => ctx.db.get(counterId));
  expect(active.countedTags).toBeDefined();
  expect(active.weeklyTags).toBeUndefined();
  expect(await usage()).toEqual(initial);
  expect(await snapshot()).toEqual(saved);
  jest.setSystemTime(saved.expiresAt - 1);
  expect(await visit()).toEqual({ Action: 2, Shōnen: 2 });
  expect(await snapshot()).toEqual(saved);

  jest.setSystemTime(saved.expiresAt);
  expect(await visit()).toEqual({ Action: 3, Shōnen: 3 });
  const refreshed = await snapshot();
  expect(refreshed.expiresAt).toBe(saved.expiresAt + sixHours);
  await t.run(async ctx => {
    await ctx.db.patch(seriesId, { tags: ["Sport"] });
    await syncSeriesCatalog(ctx, seriesId);
  });
  const counts = await t.query(api.comicSeries.tagCounts, { paginationOpts });
  expect(counts.page).toEqual([{ tag: "Sport", count: 1 }]);
  expect(await snapshot()).toEqual(refreshed);
  const nextVisit = refreshed.expiresAt + 3_600_000;
  jest.setSystemTime(nextVisit);
  expect(await snapshot()).toEqual(refreshed);
  expect(await visit()).toEqual({ Sport: 3 });
  expect((await snapshot()).expiresAt).toBe(nextVisit + sixHours);
});

test("un classement vide est valable six heures, même après la première lecture", async () => {
  const t = setup();
  const visit = () => t.action(api.comicTags.popular, {});
  expect(await visit()).toEqual([]);
  const { expiresAt } = await t.query(api.comicTags.weekly, {});
  expect(expiresAt).toBe(Date.now() + sixHours);
  await create(t);
  await t.mutation(internal.comicTags.backfill, {});
  expect(await visit()).toEqual([]);
  jest.setSystemTime(expiresAt);
  expect(await visit()).toHaveLength(2);
});

test("un recalcul en échec conserve le dernier résultat et la visite suivante peut réessayer", async () => {
  const t = setup();
  const { seriesId } = await create(t);
  await t.mutation(internal.comicTags.backfill, {});
  const visit = () => t.action(api.comicTags.popular, {});
  const previous = await visit();
  const saved = await t.query(api.comicTags.weekly, {});
  jest.setSystemTime(saved.expiresAt);
  const setViews = weeklyCount => t.run(async ctx => {
    const row = await ctx.db.query("comicViewCounts").withIndex("by_target", q => q.eq("targetId", seriesId)).unique();
    await ctx.db.patch(row._id, { weeklyCount });
  });
  await setViews(2 ** 32); // Dépasse la capacité du compteur et fait échouer le calcul.
  const log = spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(await visit()).toEqual(previous);
    expect(log).toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
  expect(await t.query(api.comicTags.weekly, {})).toEqual(saved);
  await setViews(5);
  expect((await visit()).map(entry => entry.count)).toEqual([5, 5]);
});

test("une seule visite lance la reprise et un ancien calcul ne remplace jamais le plus récent", async () => {
  const t = setup();
  const { claim, finish } = internal.comics.tagPopularity;
  const leases = await Promise.all(Array.from({ length: 5 }, () => t.mutation(claim, {})));
  const granted = leases.filter(lease => lease !== null);
  expect(granted).toHaveLength(1);
  jest.setSystemTime(Date.now() + 60_000);
  const next = await t.mutation(claim, {});
  expect(next).not.toBeNull();
  expect(await t.mutation(finish, { lease: granted[0], totals: new ArrayBuffer(0) })).toBe(false);
  // Une erreur libère le verrou sans mettre en cache de données incomplètes.
  expect(await t.mutation(finish, { lease: next })).toBe(true);
  await t.action(api.comicTags.popular, {});
  expect(await t.mutation(claim, {})).toBeNull();
});
