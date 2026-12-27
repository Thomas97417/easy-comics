import { afterEach, beforeEach, expect, jest, mock, spyOn, test } from "bun:test";
import { createConvexTest } from "../testing/convex";
import { seedFile } from "../testing/objects";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { dayMs, utcDay } from "../time";

const start = Date.UTC(2026, 2, 4, 23, 50);
const key = letter => letter.repeat(64);
beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(start);
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async ctx => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject };
  });
});
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); mock.restore(); });

async function setup() {
  const t = createConvexTest({
    "./comicViews.ts": () => import("../convex/comicViews"),
    "./comicProjects.ts": () => import("../convex/comicProjects"),
    "./comicInteractions.ts": () => import("../convex/comicInteractions"),
  });
  const owner = t.withIdentity({ subject: "alice" });
  const reader = t.withIdentity({ subject: "bob" });
  const ids = await t.run(async ctx => {
    const creatorId = await ctx.db.insert("creators", { userId: "alice", name: "Alice" });
    const cover = await seedFile(ctx, new Blob(["page"]));
    const seriesId = await ctx.db.insert("series", {
      creatorId, ownerId: "alice", title: "Voyage", description: "", chapterCount: 3,
      cover, likeCount: 0, lastPublishedAt: start, privateChapterCount: 1,
    });
    const insert = (chapter, isPrivate) => ctx.db.insert("publications", {
      creatorId, seriesId, chapter, isPrivate, title: "Chapitre " + chapter, description: "",
      pages: [cover, cover, cover, cover], likeCount: 0, commentCount: 0,
    });
    return { creatorId, first: await insert(1), hidden: await insert(2, true), next: await insert(3) };
  });
  const args = (numItems = 10, cursor = null) => ({ today: utcDay(Date.now()), paginationOpts: { numItems, cursor } });
  const dashboard = (user = owner, pagination = args()) => user.query(api.comicViews.dashboard, pagination);
  const chapter = async id => (await dashboard()).page.find(item => item._id === id);
  const report = (publicationId, token, page, finished, previous) =>
    t.mutation(api.comicViews.record, { publicationId, visitorKey: key(token), page, finished, previous });
  const expire = () => t.mutation(internal.comicViews.clearExpired, {});
  return { ...ids, t, owner, reader, args, dashboard, chapter, report, expire };
}

test("les visites dédupliquées sont privées et les arrêts n’apparaissent qu’après 24 h", async () => {
  const { t, reader, first, hidden, report, dashboard, chapter, expire } = await setup();
  await report(hidden, "a", 1);
  await report(first, "a", -1);
  await report(first, "a", 4);
  expect((await chapter(first)).totals.week.views).toBe(0);
  await report(first, "a", 0);
  await report(first, "a", 2);
  await report(first, "a", 1, true);
  await report(first, "b", 0);
  await report(first, "b", 3, true);
  await report(first, "b", 3, true);
  await report(first, "c"); // ancien client sans position
  expect((await dashboard(reader)).page).toEqual([]);
  expect((await dashboard(t)).page).toEqual([]);
  const mine = (await dashboard()).page;
  expect(mine).toHaveLength(2);
  expect(JSON.stringify(mine)).not.toContain(key("a"));
  expect(JSON.stringify(mine)).not.toContain("visitorKey");
  expect((await chapter(first)).totals.week).toEqual({ views: 3, started: 2, finished: 1, eligible: 1, continued: 0, stops: [] });
  jest.setSystemTime(start + dayMs - 1);
  await expire();
  expect((await chapter(first)).totals.week.stops).toEqual([]);
  jest.setSystemTime(start + dayMs + 10);
  await expire();
  await expire();
  expect((await chapter(first)).totals.week.stops).toEqual([0, 0, 1]);
  expect(await t.run(ctx => ctx.db.query("recentChapterViews").collect())).toEqual([]);
  await report(first, "a", 0);
  expect((await chapter(first)).totals.week.views).toBe(4);
});

test("la suite doit être publique, disponible et ouverte après la fin par le même navigateur", async () => {
  const { first, next, report, chapter } = await setup();
  const previous = { publicationId: first, visitorKey: key("a") };
  await report(first, "a", 0);
  await report(next, "b", 0, false, previous);
  jest.setSystemTime(start + 30 * 60_000);
  await report(first, "a", 3, true);
  await report(next, "b", 1, false, { ...previous, visitorKey: key("c") });
  expect((await chapter(first)).totals.week.continued).toBe(0);
  await report(next, "b", 2, false, previous);
  await report(next, "b", 3, true, previous);
  const result = await chapter(first);
  expect(result.totals.week).toMatchObject({ views: 1, started: 1, finished: 1, eligible: 1, continued: 1 });
  expect(result.daily).toEqual([{ day: utcDay(start), views: 1 }]);
  expect((await chapter(next)).totals.week).toMatchObject({ views: 1, finished: 1, eligible: 0, continued: 0 });
  await report(first, "d", 3, true);
  jest.setSystemTime(start + dayMs * 2);
  await report(next, "e", 0, false, { ...previous, visitorKey: key("d") });
  expect((await chapter(first)).totals.week.continued).toBe(1);
});

test("les périodes en jours UTC incluent aujourd’hui et la purge conserve le compteur historique", async () => {
  const { t, first, report, chapter, expire } = await setup();
  for (const day of [0, 1, 60, 61, 83, 84, 90]) {
    jest.setSystemTime(start + day * (dayMs + 10));
    await report(first, "a", 3, true);
  }
  const row = await chapter(first);
  expect(row.allTime).toBe(7);
  expect(row.totals.week.views).toBe(2);
  expect(row.totals.month.views).toBe(4);
  expect(row.totals.quarter.views).toBe(6);
  await expire();
  expect(await t.run(ctx => ctx.db.query("chapterDays").collect())).toHaveLength(6);
  expect((await chapter(first)).allTime).toBe(7);
  await t.mutation(internal.comicProjects.eraseChapterData, { publicationId: first });
  expect(await t.run(ctx => ctx.db.query("chapterDays").collect())).toHaveLength(0);
});

test("le tableau paginé compte les nouveaux abonnés encore actifs sans divulguer leur identité", async () => {
  const { t, owner, reader, args, creatorId, dashboard } = await setup();
  const audience = (client = owner) => client.query(api.comicViews.audience, args());
  const follow = (client, following) => client.mutation(api.comicInteractions.follow, { creatorId, following });
  await follow(reader, true);
  await follow(reader, true);
  jest.setSystemTime(start + 7 * dayMs);
  await follow(t.withIdentity({ subject: "lucie" }), true);
  expect((await audience(reader)).page).toEqual([]);
  expect((await audience()).page).toEqual([{ week: 1, month: 2, quarter: 2 }]);
  await follow(reader, false);
  expect((await audience()).page).toEqual([{ week: 1, month: 1, quarter: 1 }]);
  const first = await dashboard(owner, args(1));
  const second = await dashboard(owner, args(1, first.continueCursor));
  expect(first.page[0]._id).not.toBe(second.page[0]._id);
});
