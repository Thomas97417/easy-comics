import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { deleteFile } from "../files/storage";
import { eraseComment } from "./moderation";

// Un chapitre de webtoon peut contenir plusieurs centaines d’images par version.
export async function purgeHistory(ctx: MutationCtx, projectId: Id<"comicProjects">, keep?: Id<"publications">) {
  const item = await ctx.db.query("comicVersions").withIndex("by_project", q => q.eq("projectId", projectId)).first();
  if (!item) return;
  const chapter = keep && await ctx.db.get(keep);
  const protectedFiles = new Set([...(chapter?.pages ?? []), chapter?.cover]);
  for (const id of new Set([item.original, item.cover, ...item.pages ?? []])) {
    if (id && !protectedFiles.has(id)) await deleteFile(ctx, id);
  }
  await ctx.db.delete(item._id);
  await ctx.scheduler.runAfter(0, internal.comicProjects.eraseHistory, { projectId, keep });
}

export async function purgeChapterData(ctx: MutationCtx, id: Id<"publications">) {
  const batch = 32;
  const comments = await ctx.db.query("comments").withIndex("by_publication", q => q.eq("publicationId", id)).take(8);
  for (const item of comments) await eraseComment(ctx, item);
  const groups = await Promise.all([
    ctx.db.query("publicationLikes").withIndex("by_publication_and_user", q => q.eq("publicationId", id)).take(batch),
    ctx.db.query("chapterDays").withIndex("by_chapter_day", q => q.eq("publicationId", id)).take(batch),
    ctx.db.query("recentChapterViews").withIndex("by_publication_and_visitor", q => q.eq("publicationId", id)).take(batch),
    ctx.db.query("comicNotifications").withIndex("by_publication", q => q.eq("publicationId", id)).take(batch),
    ctx.db.query("episodeStats").withIndex("by_publication", q => q.eq("publicationId", id)).take(batch),
    ctx.db.query("comicReadingProgress").withIndex("by_publication", q => q.eq("progress.publicationId", id)).take(batch),
    ctx.db.query("comicReadingHistory").withIndex("by_publication", q => q.eq("publicationId", id)).take(batch),
  ]);
  for (const group of groups) for (const row of group) await ctx.db.delete(row._id);
  if (comments.length === 8 || groups.some(group => group.length === batch)) {
    await ctx.scheduler.runAfter(0, internal.comicProjects.eraseChapterData, { publicationId: id });
  }
}

type DraftBatch = { ownerId: string; draftKey: string; cursor: string | null };

// Les fichiers du dessin sont dans le .comic. Seules les fiches de série peuvent
// encore référencer une pièce jointe de cette conversation après la suppression.
export async function purgeDraftData(ctx: MutationCtx, args: DraftBatch): Promise<void> {
  const { ownerId, draftKey, cursor } = args;
  const next = async (cursor: string | null) => {
    await ctx.scheduler.runAfter(0, internal.comicProjects.eraseDraftData, { ownerId, draftKey, cursor });
  };
  if (cursor === null) {
    for (const table of ["agentThreads", "agentAttempts", "agentTurns", "agentMemories", "agentStoryBoards", "seriesDraftNumbers"] as const) {
      const batch = await ctx.db.query(table).withIndex("by_draft", q =>
        q.eq("ownerId", ownerId).eq("draftKey", draftKey)).take(8);
      for (const row of batch) await ctx.db.delete(row._id);
      if (batch.length === 8) return next(null);
    }
    const alerts = await ctx.db.query("comicNotifications").withIndex("by_agent_draft", q =>
      q.eq("recipientId", ownerId).eq("agent.draftKey", draftKey)).take(32);
    const cards = await ctx.db.query("agentCards").withIndex("by_draft", q =>
      q.eq("ownerId", ownerId).eq("draftKey", draftKey)).filter(q =>
      q.or(q.eq(q.field("seriesId"), null), q.eq(q.field("seriesId"), undefined))).take(32);
    for (const row of [...alerts, ...cards]) await ctx.db.delete(row._id);
    if (alerts.length === 32 || cards.length === 32) return next(null);
  }
  const files = await ctx.db.query("agentFiles").withIndex("by_draft", q =>
    q.eq("ownerId", ownerId).eq("draftKey", draftKey)).paginate({ cursor, numItems: 16 });
  for (const file of files.page) {
    if (await ctx.db.query("agentCards").withIndex("by_image", q => q.eq("image", file._id)).first()) continue;
    await deleteFile(ctx, file.storage);
    await ctx.db.delete(file._id);
  }
  if (!files.isDone) await next(files.continueCursor);
}
