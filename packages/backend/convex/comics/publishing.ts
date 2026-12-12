import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation } from "../_generated/server";
import { authorName, chapterSeries } from "./shared";

export const publish = internalMutation({
  args: {
    ownerId: v.string(),
    name: v.string(),
    projectId: v.id("comicProjects"),
    revision: v.number(),
    description: v.string(),
    seriesId: v.optional(v.string()),
    pages: v.array(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const project = await ctx.db.get(args.projectId);
    if (!project || project.ownerId !== args.ownerId) return { error: "Projet introuvable.", status: 404 };
    if (project.publicationId) return { publicationId: project.publicationId, usedUpload: false };
    if (project.revision !== args.revision) {
      return { error: "Le projet a été modifié. Rouvrez la fenêtre de publication.", status: 409 };
    }
    if (project.pageCount !== args.pages.length) return { error: "Des pages sont manquantes.", status: 400 };
    const series = args.seriesId ? await chapterSeries(ctx, args.seriesId, args.ownerId) : null;
    if (args.seriesId && !series) return { error: "Choisissez une de vos séries.", status: 404 };

    const creator = await ctx.db.query("creators")
      .withIndex("by_user", (q) => q.eq("userId", args.ownerId))
      .unique();
    const name = authorName(args.name);
    const creatorId = creator?._id ?? await ctx.db.insert("creators", { userId: args.ownerId, name });
    if (creator && creator.name !== name) await ctx.db.patch(creatorId, { name });

    const chapter = series ? series.chapterCount + 1 : undefined;
    const publicationId = await ctx.db.insert("publications", {
      creatorId, title: project.title, description: args.description,
      seriesId: series?._id, chapter, pages: args.pages, likeCount: 0, commentCount: 0,
    });
    await ctx.db.patch(project._id, { publicationId });
    if (series && chapter !== undefined) {
      await ctx.db.patch(series._id, {
        chapterCount: chapter,
        creatorId,
        cover: series.cover ?? args.pages[0],
        lastPublishedAt: Date.now(),
      });
      await ctx.scheduler.runAfter(0, internal.comicNotifications.deliver, { publicationId, source: "series", cursor: null });
    }
    await ctx.scheduler.runAfter(0, internal.comicNotifications.deliver, { publicationId, source: "creator", cursor: null });
    return { publicationId, usedUpload: true };
  },
});
