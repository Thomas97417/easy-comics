import { ConvexError } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { requireComicUser } from "./shared";

export function isModerator(userId: string) {
  return !!userId && !!process.env.MODERATOR_USER_IDS?.split(",").some(id => id.trim() === userId);
}

export function blockFor(ctx: QueryCtx, userId: string, authorId: string) {
  return ctx.db.query("blockedAuthors").withIndex("by_user", q =>
    q.eq("userId", userId).eq("authorId", authorId)).unique();
}

export async function commentAccess(ctx: QueryCtx, id: Id<"comments">) {
  const user = await requireComicUser(ctx);
  const comment = await ctx.db.get(id);
  const chapter = comment && await ctx.db.get(comment.publicationId);
  const creator = chapter && await ctx.db.get(chapter.creatorId);
  const own = comment?.authorId === user._id;
  const moderate = creator?.userId === user._id || isModerator(user._id);
  if (!comment || !chapter || !creator || (chapter.isPrivate && !own && !moderate)) {
    throw new ConvexError("Commentaire introuvable.");
  }
  return { user, comment, chapter, creator, own, moderate };
}

export async function clearReports(ctx: MutationCtx, commentId: Id<"comments">) {
  const reports = await ctx.db.query("commentReports").withIndex("by_comment", q => q.eq("commentId", commentId)).take(64);
  for (const report of reports) await ctx.db.delete(report._id);
  if (reports.length === 64) await ctx.scheduler.runAfter(0, internal.comicInteractions.clearReports, { commentId });
}

export async function eraseComment(ctx: MutationCtx, comment: Doc<"comments">) {
  const chapter = await ctx.db.get(comment.publicationId);
  if (chapter) await ctx.db.patch(chapter._id, { commentCount: Math.max(0, chapter.commentCount - 1) });
  await ctx.db.delete(comment._id);
  await clearReports(ctx, comment._id);
}
