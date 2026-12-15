import { expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { setChapterPublished } from "../convex/comics/visibility";
import { createConvexTest } from "./convex";

test("le sitemap suit la visibilité des chapitres et ne renvoie que les identifiants publics", async () => {
  const t = createConvexTest({ "./comicPublications.ts": () => import("../convex/comicPublications") });
  const { creatorId, seriesId, chapterId } = await t.run(async (ctx) => {
    const creatorId = await ctx.db.insert("creators", { userId: "alice", name: "Alice" });
    const seriesId = await ctx.db.insert("series", {
      ownerId: "alice", creatorId, title: "L’envol", description: "", chapterCount: 1, likeCount: 0,
    });
    const entry = { creatorId, description: "", pages: [], likeCount: 0, commentCount: 0 };
    const chapterId = await ctx.db.insert("publications", { ...entry, seriesId, chapter: 1, title: "Premier vol" });
    await ctx.db.insert("publications", { ...entry, title: "Secret", isPrivate: true });
    return { creatorId, seriesId, chapterId };
  });

  const sitemap = () => t.query(api.comicPublications.sitemap, { cursor: null });
  const toggle = (published) => t.run(async (ctx) => setChapterPublished(ctx, await ctx.db.get(chapterId), published));
  const visible = { page: [{ _id: chapterId, creatorId, seriesId }], next: null };
  expect(await sitemap()).toEqual(visible);
  await toggle(false);
  expect(await sitemap()).toEqual({ page: [], next: null });
  await toggle(true);
  expect(await sitemap()).toEqual(visible);
});
