import { seedFile, publicUrl } from "../testing/objects";
import { afterEach, beforeEach, expect, jest, mock, spyOn, test } from "bun:test";
import { createConvexTest } from "../testing/convex";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { setChapterPublished } from "../convex/comics/visibility";

const day = 24 * 60 * 60 * 1000;

beforeEach(() => {
  jest.useFakeTimers();
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject };
  });
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  mock.restore();
});

function setup() {
  const t = createConvexTest({
    "./comicCreators.ts": () => import("../convex/comicCreators"),
    "./comicInteractions.ts": () => import("../convex/comicInteractions"),
    "./comicPublications.ts": () => import("../convex/comicPublications"),
    "./comicViews.ts": () => import("../convex/comicViews"),
  });
  const rank = (period, numItems = 12, cursor = null) =>
    t.query(api.comicCreators.ranking, { period, paginationOpts: { cursor, numItems } });
  const view = (publicationId, key = "a") =>
    t.mutation(api.comicViews.record, { publicationId, visitorKey: key.repeat(64) });
  const profile = (creatorId) => t.query(api.comicPublications.creator, { creatorId });
  return { t, rank, view, profile };
}

async function createAuthor(t, name) {
  return t.run(async (ctx) => {
    const creatorId = await ctx.db.insert("creators", { userId: name, name });
    const cover = await seedFile(ctx, new Blob([name]));
    const next = await seedFile(ctx, new Blob([name, "2"]));
    const seriesId = await ctx.db.insert("series", {
      ownerId: name, creatorId, title: `Série de ${name}`, genre: "Humour", description: "",
      chapterCount: 2, cover, likeCount: 0, lastPublishedAt: Date.now(),
    });
    const chapter = (number) => ctx.db.insert("publications", {
      creatorId, seriesId, chapter: number, title: `Chapitre ${number}`, description: "",
      pages: [number === 1 ? cover : next], likeCount: 0, commentCount: 0,
    });
    return { creatorId, seriesId, first: await chapter(1), second: await chapter(2) };
  });
}

test("le menu retrouve uniquement le profil créateur du compte connecté", async () => {
  const { t } = setup();
  const { creatorId } = await createAuthor(t, "Camille");
  expect(await t.query(api.comicCreators.myCreatorId)).toBeNull();
  expect(await t.withIdentity({ subject: "lecteur" }).query(api.comicCreators.myCreatorId)).toBeNull();
  expect(await t.withIdentity({ subject: "Camille" }).query(api.comicCreators.myCreatorId)).toBe(creatorId);
});

test("les deux classements reprennent la photo publique du profil et sa suppression", async () => {
  const { t, rank, view } = setup();
  const { creatorId, first } = await createAuthor(t, "Camille");
  await view(first);
  const avatar = await t.run(async (ctx) => {
    const id = await seedFile(ctx, new Blob(["portrait"], { type: "image/webp" }));
    await ctx.db.patch(creatorId, { searchAvatar: id });
    return publicUrl(ctx, id);
  });
  expect(avatar).toBeTruthy();
  expect((await rank("week")).page[0].avatar).toBe(avatar);
  expect((await rank("all")).page[0].avatar).toBe(avatar);
  await t.run((ctx) => ctx.db.patch(creatorId, { searchAvatar: null }));
  expect((await rank("week")).page[0].avatar).toBeNull();
});

test("les vues uniques de chaque chapitre comptent 7 jours dans le classement hebdomadaire et restent au général", async () => {
  const { t, rank, view, profile } = setup();
  const a = await createAuthor(t, "Camille");
  const b = await createAuthor(t, "Jo");
  expect((await rank("week")).page).toEqual([]);
  const start = Date.now();
  await view(a.first);
  await view(a.first);
  await view(a.second);
  jest.setSystemTime(start + day + 1);
  await t.mutation(internal.comicViews.clearExpired, {});
  await view(b.first);
  const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  expect(jobs.map(({ name, scheduledTime, args }) => [name, scheduledTime, args])).toEqual([
    ["comicViews:expireWeeklyView", start + 7 * day, [{ publicationId: a.first }]],
    ["comicViews:expireWeeklyView", start + 7 * day, [{ publicationId: a.second }]],
    ["comicViews:expireWeeklyView", start + 8 * day + 1, [{ publicationId: b.first }]],
  ]);
  jest.setSystemTime(start + 7 * day - 1);
  expect((await rank("week")).page).toMatchObject([{ name: "Camille", viewCount: 2 }, { name: "Jo", viewCount: 1 }]);
  jest.setSystemTime(start + 7 * day);
  for (const job of jobs.slice(0, 2)) await t.mutation(internal.comicViews.expireWeeklyView, job.args[0]);
  expect((await rank("week")).page).toMatchObject([{ name: "Jo", viewCount: 1 }]);
  const first = await rank("all", 1);
  expect(first.page).toMatchObject([{ name: "Camille", viewCount: 2 }]);
  expect((await rank("all", 1, first.continueCursor)).page).toMatchObject([{ name: "Jo", viewCount: 1 }]);
  expect(await profile(a.creatorId)).toMatchObject({ viewCount: 2, weeklyViewCount: 0 });
});

test("la visibilité des chapitres contrôle les chiffres et les couvertures du profil et du classement", async () => {
  const { t, rank, view, profile } = setup();
  const { creatorId, first, second } = await createAuthor(t, "Jo");
  const publish = (id, value) => t.run(async (ctx) => setChapterPublished(ctx, await ctx.db.get(id), value));
  const reader = t.withIdentity({ subject: "lecteur" });
  await reader.mutation(api.comicInteractions.follow, { creatorId, following: true });
  await view(first);
  await view(second);
  const cover = (await rank("all")).page[0].series[0].cover;
  await publish(first, false);
  await view(first, "b");
  expect((await rank("week")).page[0].series[0].cover).not.toEqual(cover);
  expect(await profile(creatorId)).toMatchObject({
    followerCount: 1, viewCount: 1, weeklyViewCount: 1, chapterCount: 1, seriesCount: 1, genres: ["Humour"],
  });
  await publish(second, false);
  expect((await rank("week")).page).toEqual([]);
  expect((await rank("all")).page).toEqual([]);
  expect(await profile(creatorId)).toMatchObject({ genres: [], seriesCount: 0, chapterCount: 0 });
  await t.mutation(internal.comicViews.expireWeeklyView, { publicationId: first });
  await publish(first, true);
  expect(await profile(creatorId)).toMatchObject({ viewCount: 1, weeklyViewCount: 0 });
  expect((await rank("all")).page[0].series[0].cover).toBe(cover);
});

test("la reprise de l’historique ignore les compteurs des séries et peut être relancée", async () => {
  const { t, rank, view } = setup();
  const { seriesId, first, second } = await createAuthor(t, "Léa");
  await t.run(async (ctx) => {
    await ctx.db.insert("comicViewCounts", { targetId: first, count: 10 });
    await ctx.db.insert("comicViewCounts", { targetId: second, count: 2 });
    await ctx.db.insert("comicViewCounts", { targetId: seriesId, count: 12 });
    await ctx.db.insert("recentChapterViews", { publicationId: first, visitorKey: "a".repeat(64) });
  });
  await view(first, "b");
  await t.mutation(internal.comicViews.backfillCreatorViews, {});
  await t.mutation(internal.comicViews.backfillCreatorViews, {});
  expect((await rank("all")).page).toMatchObject([{ viewCount: 13 }]);
  expect((await rank("week")).page).toMatchObject([{ viewCount: 2 }]);
});

test("chaque créateur peut modifier et effacer uniquement sa propre bio", async () => {
  const { t, profile } = setup();
  const a = await createAuthor(t, "Jo");
  const b = await createAuthor(t, "Camille");
  const owner = t.withIdentity({ subject: "Jo" });
  const update = (bio) => owner.mutation(api.comicCreators.updateBio, { bio });
  await expect(t.mutation(api.comicCreators.updateBio, { bio: "Essai" })).rejects.toThrow("Connectez-vous");
  await expect(update("a".repeat(281))).rejects.toThrow("280");
  await update("  Dessin et collage.  ");
  expect((await profile(a.creatorId)).bio).toBe("Dessin et collage.");
  expect((await profile(b.creatorId)).bio).toBeUndefined();
  await update("");
  expect((await profile(a.creatorId)).bio).toBeUndefined();
});
