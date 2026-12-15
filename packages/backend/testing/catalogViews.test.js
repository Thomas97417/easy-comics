import { expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { createConvexTest } from "./convex";

test("Découvrir affiche les vues du dernier chapitre public et le profil celles de la série", async () => {
  const t = createConvexTest({
    "./comicPublications.ts": () => import("../convex/comicPublications"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
  });
  const { creatorId, seriesId, chapterId } = await t.run(async (ctx) => {
    const creatorId = await ctx.db.insert("creators", { userId: "alice", name: "Alice" });
    const seriesId = await ctx.db.insert("series", {
      ownerId: "alice", creatorId, title: "Mars", description: "", likeCount: 0,
      chapterCount: 3, privateChapterCount: 1, lastPublishedAt: 123,
    });
    const base = { seriesId, creatorId, description: "", pages: [], likeCount: 0, commentCount: 0 };
    await ctx.db.insert("publications", { ...base, title: "Le départ", chapter: 1 });
    const chapterId = await ctx.db.insert("publications", { ...base, title: "Le voyage", chapter: 2 });
    await ctx.db.insert("publications", { ...base, title: "Le retour", chapter: 3, isPrivate: true });
    return { creatorId, seriesId, chapterId };
  });

  const paginationOpts = { cursor: null, numItems: 12 };
  const chapters = () => t.query(api.comicPublications.latestBySeries, { paginationOpts });
  const profile = () => t.query(api.comicSeries.listByCreator, { creatorId, paginationOpts });
  expect((await chapters()).page[0].viewCount).toBe(0);
  expect((await profile()).page[0].viewCount).toBe(0);

  await t.run(async (ctx) => {
    await ctx.db.insert("comicViewCounts", { targetId: chapterId, count: 7 });
    await ctx.db.insert("comicViewCounts", { targetId: seriesId, count: 19 });
  });
  expect((await chapters()).page).toEqual([expect.objectContaining({ _id: chapterId, viewCount: 7 })]);
  expect((await profile()).page).toEqual([expect.objectContaining({
    _id: seriesId, viewCount: 19, chapterCount: 2, lastPublishedAt: 123,
  })]);
});
