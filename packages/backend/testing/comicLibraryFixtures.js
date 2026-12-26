import { spyOn } from "bun:test";
import { api } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { createConvexTest } from "./convex";
import { seedFile } from "./objects";

const collections = api.comicCollections;
const library = api.comicLibrary;
export const paginationOpts = { cursor: null, numItems: 12 };

export async function setup() {
  const t = createConvexTest({
    "./comicReading.ts": () => import("../convex/comicReading"),
    "./comicCollections.ts": () => import("../convex/comicCollections"),
    "./comicInteractions.ts": () => import("../convex/comicInteractions"),
    "./comicNotifications.ts": () => import("../convex/comicNotifications"),
    "./comicLibrary.ts": () => import("../convex/comicLibrary"),
    "./chapterAlerts.ts": () => import("../convex/chapterAlerts"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
    "./comicPublications.ts": () => import("../convex/comicPublications"),
  });
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async ctx => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject, emailVerified: true };
  });
  const a = t.withIdentity({ subject: "alice" });
  const b = t.withIdentity({ subject: "bob" });
  const { page, seriesId, creatorId } = await t.run(async ctx => {
    const page = await seedFile(ctx, new Blob(["planche"]));
    const creatorId = await ctx.db.insert("creators", { userId: "camille", name: "Camille" });
    const seriesId = await ctx.db.insert("series", {
      ownerId: "camille", creatorId, title: "Jade", description: "", chapterCount: 0, likeCount: 0,
    });
    return { page, creatorId, seriesId };
  });
  const publish = (chapter, isPrivate) => t.run(async ctx => {
    const id = await ctx.db.insert("publications", {
      creatorId, chapter, isPrivate, seriesId: chapter ? seriesId : undefined, title: "Jade " + chapter,
      description: "", pages: [page, page], likeCount: 0, commentCount: 0,
    });
    if (chapter) {
      const series = await ctx.db.get(seriesId);
      await ctx.db.patch(seriesId, {
        chapterCount: chapter, lastPublishedAt: Date.now(),
        privateChapterCount: (series.privateChapterCount ?? 0) + Number(!!isPrivate),
      });
    }
    return id;
  });
  const first = await publish(1);
  return {
    t, a, b, seriesId, first, publish,
    read: (publicationId, reachedEnd = false) => a.mutation(api.comicReading.save, {
      expectedUserId: "alice", progress: { publicationId, mode: "page", index: reachedEnd ? 1 : 0, zoom: 100, x: 0, y: 0 }, reachedEnd,
    }),
    like: liked => a.mutation(api.comicInteractions.likeSeries, { seriesId, liked }),
    follow: following => a.mutation(api.comicInteractions.followSeries, { seriesId, following }),
    list: async shelf => (await a.query(library.list, { shelf, paginationOpts })).page,
    items: async query => (await a.query(query, { paginationOpts })).page.map(row => row.publicationId),
    set: (shelf, selected = true) => a.mutation(collections.setItem, { seriesId, shelf, selected }),
  };
}
