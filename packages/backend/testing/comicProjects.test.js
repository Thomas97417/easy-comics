import { seedFile, publicUrl } from "./objects";
import { expect, spyOn, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { createConvexTest } from "./convex";

test("Mes projets joint les statistiques du chapitre et conserve les brouillons privés sans exposer les planches", async () => {
  const t = createConvexTest({ "./comicProjects.ts": () => import("../convex/comicProjects") });
  const auth = spyOn(authComponent, "safeGetAuthUser").mockImplementation(async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject };
  });
  try {
    const ownerId = "alice";
    const original = await t.run((ctx) => seedFile(ctx, new Blob(["planche"])));
    const render = await t.run(ctx => seedFile(ctx, new Blob(["rendu public"])));
    const cover = await t.run(ctx => publicUrl(ctx, render));
    await t.run(async (ctx) => {
      const creatorId = await ctx.db.insert("creators", { userId: ownerId, name: "Alice" });
      const seriesId = await ctx.db.insert("series", {
        ownerId, creatorId, title: "L'orbite", genre: "Science-fiction", description: "", chapterCount: 2, likeCount: 10,
      });
      const publicationId = await ctx.db.insert("publications", {
        creatorId, seriesId, chapter: 2, title: "Mars", description: "Le voyage", pages: [render], likeCount: 4, commentCount: 1,
      });
      await ctx.db.insert("comicViewCounts", { targetId: publicationId, count: 15 });
      const base = { ownerId, original, pageCount: 1, revision: 1 };
      await ctx.db.insert("comicProjects", { ...base, title: "Mars", draftKey: "a", updatedAt: 1, publicationId });
      await ctx.db.insert("comicProjects", { ...base, title: "Suite", draftKey: "b", updatedAt: 2 });
    });

    const list = (client, visibility) => client.query(api.comicProjects.listMine, {
      paginationOpts: { cursor: null, numItems: 12 }, visibility,
    });
    const author = t.withIdentity({ subject: ownerId });
    const { page: [draft, project] } = await list(author);
    expect(draft.createdAt).toBeGreaterThan(0);
    expect(draft.publication).toBeNull();
    expect(project.publication).toEqual({
      title: "Mars", pageCount: 1, cover, seriesTitle: "L'orbite", chapter: 2, description: "Le voyage", genre: "Science-fiction",
      viewCount: 15, likeCount: 4, commentCount: 1,
    });
    const stats = (client, projectId = project._id) => client.query(api.comicProjects.publicationStats, { projectId });
    expect(await stats(author)).toEqual({ viewCount: 15, likeCount: 4, commentCount: 1 });
    expect(await stats(author, draft._id)).toBeNull();
    expect(await stats(t.withIdentity({ subject: "bob" }))).toBeNull();
    expect(await stats(t)).toBeNull();
    expect(project).not.toHaveProperty("original");
    expect((await list(author, "public")).page).toEqual([project]);
    expect((await list(author, "private")).page).toEqual([draft]);
    expect((await list(t.withIdentity({ subject: "bob" }))).page).toEqual([]);
    expect((await list(t)).page).toEqual([]);
  } finally {
    auth.mockRestore();
  }
});
