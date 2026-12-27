import type { MutationCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { deleteFile } from "../files/storage";
import { creatorByUser } from "./creatorProfile";
import { eraseComment } from "./moderation";
import { eraseChapter, purgeProject } from "./projectLifecycle";
import { releaseThumbnails } from "./thumbnails";
import { getCreatorViews, getViewCounter } from "./views";
import type { Choices } from "./closureChoices";

// Traiter un projet volumineux à la fois. Les fichiers du chapitre en ligne
// restent indépendants du projet lorsque seul le brouillon est supprimé.
export async function closeAccount(ctx: MutationCtx, choices: Choices): Promise<void> {
  const { userId, comments, projects, publications } = choices;
  const next = async () => { await ctx.scheduler.runAfter(0, internal.comicCreations.closeAccount, choices); };
  if (comments) {
    const rows = await ctx.db.query("comments").withIndex("by_author", q => q.eq("authorId", userId)).take(8);
    for (const row of rows) await eraseComment(ctx, row);
    if (rows.length === 8) return next();
  }
  const groups = await Promise.all([
    ctx.db.query("blockedAuthors").withIndex("by_user", q => q.eq("userId", userId)).take(32),
    ctx.db.query("blockedAuthors").withIndex("by_author", q => q.eq("authorId", userId)).take(32),
    ctx.db.query("commentReports").withIndex("by_reporter", q => q.eq("reporterId", userId)).take(32),
  ]);
  for (const group of groups) for (const row of group) await ctx.db.delete(row._id);
  if (groups.some(rows => rows.length === 32)) return next();

  if (projects) {
    const project = await ctx.db.query("comicProjects").withIndex("by_owner_and_update", q => q.eq("ownerId", userId)).first();
    if (project) {
      await purgeProject(ctx, project, !publications);
      return next();
    }
  }
  if (!publications) return;
  const creator = await creatorByUser(ctx, userId);
  if (creator) {
    const chapter = await ctx.db.query("publications").withIndex("by_creator_and_visibility", q => q.eq("creatorId", creator._id)).first();
    if (chapter) {
      const project = await ctx.db.query("comicProjects").withIndex("by_owner_and_publication", q =>
        q.eq("ownerId", userId).eq("publicationId", chapter._id)).first();
      if (project) {
        // Les sources privées conservées restent modifiables. Ne pas laisser de lien vers le rendu supprimé.
        const version = await ctx.db.query("comicVersions").withIndex("by_project", q => q.eq("projectId", project._id))
          .order("desc").filter(q => q.eq(q.field("number"), project.publicationVersion ?? 1)).first();
        if (version) await ctx.db.patch(version._id, { pages: undefined, cover: undefined });
        await ctx.db.patch(project._id, {
          publicationId: undefined, publicationVersion: undefined, publishedRevision: undefined, publicationIsPrivate: undefined,
        });
      }
      await eraseChapter(ctx, chapter);
      return next();
    }
    const followers = await ctx.db.query("creatorFollows").withIndex("by_creator", q => q.eq("creatorId", creator._id)).take(64);
    for (const item of followers) await ctx.db.delete(item._id);
    if (followers.length === 64) return next();
    const views = await getCreatorViews(ctx, creator._id);
    if (views) await ctx.db.delete(views._id);
    await ctx.db.delete(creator._id);
  }
  const series = await ctx.db.query("series").withIndex("by_owner", q => q.eq("ownerId", userId)).first();
  if (series) {
    const entries = await Promise.all([
      ctx.db.query("seriesLikes").withIndex("by_series", q => q.eq("seriesId", series._id)).take(64),
      ctx.db.query("seriesHearts").withIndex("by_series_and_user", q => q.eq("seriesId", series._id)).take(64),
      ctx.db.query("comicLibraryItems").withIndex("by_series", q => q.eq("seriesId", series._id)).take(64),
    ]);
    for (const group of entries) for (const row of group) await ctx.db.delete(row._id);
    if (entries.some(group => group.length === 64)) return next();
    const views = await getViewCounter(ctx, series._id);
    if (views) await ctx.db.delete(views._id);
    await ctx.db.delete(series._id);
    if (series.cover) await deleteFile(ctx, series.cover);
    await releaseThumbnails(ctx, [series]);
    return next();
  }
  const counts = await ctx.db.query("comicCreationCounts").withIndex("by_owner", q => q.eq("ownerId", userId)).first();
  if (counts) await ctx.db.delete(counts._id);
}
