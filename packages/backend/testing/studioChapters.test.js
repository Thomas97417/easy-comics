import { seedFile } from "./objects";
import { expect, spyOn, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { createConvexTest } from "./convex";

function studio() {
  const t = createConvexTest({
    "./comicProjects.ts": () => import("../convex/comicProjects"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
  });
  const auth = spyOn(authComponent, "safeGetAuthUser").mockImplementation(async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject };
  });
  return { t, auth };
}

test("l’atelier ne propose que les projets éditables de la série, dans l’ordre des chapitres, même privés", async () => {
  const { t, auth } = studio();
  try {
    const ownerId = "alice";
    const original = await t.run((ctx) => seedFile(ctx, new Blob(["planche"])));
    const { seriesId, first, second } = await t.run(async (ctx) => {
      const creatorId = await ctx.db.insert("creators", { userId: ownerId, name: "Alice" });
      const album = { ownerId, creatorId, title: "Dragon", description: "", chapterCount: 3, likeCount: 0 };
      const seriesId = await ctx.db.insert("series", album);
      const other = await ctx.db.insert("series", album);
      async function publish(seriesId, chapter, title, isPrivate) {
        const publicationId = await ctx.db.insert("publications", {
          creatorId, seriesId, chapter, title, isPrivate, description: "", pages: [original], likeCount: 0, commentCount: 0,
        });
        if (chapter === 3) return;
        return ctx.db.insert("comicProjects", {
          ownerId, title, original, draftKey: crypto.randomUUID(), revision: 1, updatedAt: 1, pageCount: 1,
          publicationId, publicationIsPrivate: isPrivate, targetSeries: other,
        });
      }
      const second = await publish(seriesId, 2, "Sous la coquille");
      await publish(other, 1, "Autre série");
      const first = await publish(seriesId, 1, "Le sommet des cendres", true);
      await publish(seriesId, 3, "Sans fichier de travail");
      return { seriesId, first, second };
    });
    const author = t.withIdentity({ subject: ownerId });
    const current = await author.query(api.comicProjects.getMine, { projectId: second });
    expect(current).toMatchObject({ seriesId, chapter: 2 });
    const paginationOpts = { cursor: null, numItems: 10 };
    const index = await author.query(api.comicSeries.studioList, { paginationOpts });
    expect(index.page).toHaveLength(2);
    expect(index.page).toContainEqual({ _id: seriesId, title: "Dragon" });
    const projects = await author.query(api.comicProjects.studioList, { paginationOpts });
    expect(projects.page.find(({ _id }) => _id === second)).toEqual(current);
    expect(projects.page.find(({ _id }) => _id === first)).toMatchObject({ seriesId, chapter: 1, publicationIsPrivate: true });
    for (const other of [t, t.withIdentity({ subject: "bob" })]) {
      expect((await other.query(api.comicProjects.studioList, { paginationOpts })).page).toEqual([]);
      expect((await other.query(api.comicSeries.studioList, { paginationOpts })).page).toEqual([]);
    }
    const list = (client, cursor = null, numItems = 12) => client.query(api.comicSeries.studioChapters, {
      seriesId, paginationOpts: { cursor, numItems },
    });
    const page = await list(author, null, 1);
    expect(page.page).toEqual([{ projectId: first, title: "Le sommet des cendres", chapter: 1, isPrivate: true }]);
    expect((await list(author, page.continueCursor)).page).toEqual([{ projectId: second, title: "Sous la coquille", chapter: 2 }]);
    expect((await list(t.withIdentity({ subject: "bob" }))).page).toEqual([]);
    expect((await list(t)).page).toEqual([]);
  } finally {
    auth.mockRestore();
  }
});

test("les brouillons de série sont privés, paginés par date et distincts des chapitres publiés ou programmés", async () => {
  const { t, auth } = studio();
  try {
    const ownerId = "alice";
    const original = await t.run((ctx) => seedFile(ctx, new Blob(["planche"])));
    const { seriesId, first, last } = await t.run(async (ctx) => {
      const creatorId = await ctx.db.insert("creators", { userId: ownerId, name: "Alice" });
      const album = { ownerId, creatorId, title: "Dragon", description: "", chapterCount: 1, likeCount: 0 };
      const seriesId = await ctx.db.insert("series", album);
      const other = await ctx.db.insert("series", album);
      const add = (title, updatedAt, overrides = {}) => ctx.db.insert("comicProjects", {
        targetSeries: seriesId, title, draftKey: title, ownerId, pageCount: 1, original, revision: 1, updatedAt, ...overrides,
      });
      const first = await add("Premier", 1);
      const last = await add("Dernier", 2);
      await add("Autre série", 3, { targetSeries: other });
      await add("Autre auteur", 4, { ownerId: "bob" });
      const publicationId = await ctx.db.insert("publications", {
        creatorId, seriesId, chapter: 1, title: "Privé", isPrivate: true,
        description: "", pages: [original], likeCount: 0, commentCount: 0,
      });
      await add("Privé", 5, { publicationId, publicationIsPrivate: true });
      const job = await ctx.scheduler.runAfter(3600000, internal.comics.publishing.release, { projectId: last });
      await add("Programmé", 6, { scheduled: {
        job, at: Date.now() + 3600000, seriesId, title: "Programmé", description: "", revision: 1,
        pages: [original], cover: original, slices: [1080],
      } });
      await ctx.scheduler.cancel(job);
      return { seriesId, first, last };
    });
    const list = (client, cursor = null) => client.query(api.comicSeries.studioDrafts, {
      seriesId, paginationOpts: { cursor, numItems: 1 },
    });
    const author = t.withIdentity({ subject: ownerId });
    const { page: projects } = await author.query(api.comicProjects.studioList, { paginationOpts: { cursor: null, numItems: 10 } });
    expect(projects.find(({ title }) => title === "Programmé")).toMatchObject({ seriesId, scheduledAt: expect.any(Number) });
    expect(projects.find(({ _id }) => _id === first)).toMatchObject({ targetSeries: seriesId });
    expect(projects.some(({ title }) => title === "Autre auteur")).toBe(false);
    const page = await list(author);
    expect(page.page).toEqual([{ projectId: last, draftKey: "Dernier", title: "Dernier", updatedAt: 2, pageCount: 1 }]);
    const next = await list(author, page.continueCursor);
    expect(next.page.map((item) => item.projectId)).toEqual([first]);
    expect(next.isDone).toBe(true);
    expect((await list(t.withIdentity({ subject: "bob" }))).page).toEqual([]);
    expect((await list(t)).page).toEqual([]);
  } finally {
    auth.mockRestore();
  }
});
