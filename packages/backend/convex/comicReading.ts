import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { readingMode, readingProgress, readingTarget } from "./comics/reading";
import { requireComicUser } from "./comics/shared";
import { rateLimiter } from "./rateLimits";

function preference(ctx: QueryCtx, userId: string) {
  return ctx.db.query("comicReadingPreferences").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
}

function bookmark(ctx: QueryCtx, userId: string, targetId: Id<"series"> | Id<"publications">) {
  return ctx.db.query("comicReadingProgress")
    .withIndex("by_user_and_target", (q) => q.eq("userId", userId).eq("targetId", targetId))
    .unique();
}

export const get = query({
  args: { targetId: readingTarget },
  handler: async (ctx, { targetId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return null;
    const [settings, saved] = await Promise.all([
      preference(ctx, user._id), bookmark(ctx, user._id, targetId),
    ]);
    const chapter = saved && await ctx.db.get(saved.progress.publicationId);
    const available = chapter && !chapter.isPrivate && (chapter.seriesId ?? chapter._id) === targetId;
    return {
      userId: user._id,
      mode: settings?.mode ?? null,
      progress: available && saved ? saved.progress : null,
    };
  },
});

async function readerId(ctx: MutationCtx, expectedUserId: string) {
  const user = await requireComicUser(ctx);
  // Un envoi différé peut arriver après un changement de compte sur le même appareil.
  if (user._id !== expectedUserId) throw new ConvexError("La session de lecture a changé.");
  await rateLimiter.limit(ctx, "reading", { key: user._id, throws: true });
  return user._id;
}

export const setMode = mutation({
  args: { expectedUserId: v.string(), mode: readingMode },
  handler: async (ctx, { expectedUserId, mode }) => {
    const userId = await readerId(ctx, expectedUserId);
    const existing = await preference(ctx, userId);
    if (!existing) await ctx.db.insert("comicReadingPreferences", { userId, mode });
    else if (existing.mode !== mode) await ctx.db.patch(existing._id, { mode });
  },
});

export const save = mutation({
  args: { expectedUserId: v.string(), progress: readingProgress },
  handler: async (ctx, { expectedUserId, progress }) => {
    const userId = await readerId(ctx, expectedUserId);
    const { publicationId, index, zoom, x, y } = progress;
    const chapter = await ctx.db.get(publicationId);
    if (!chapter || chapter.isPrivate) throw new ConvexError("Cette publication est introuvable.");
    if (!Number.isInteger(index) || index < 0 || index >= chapter.pages.length ||
      !Number.isInteger(zoom) || zoom < 50 || zoom > 300 ||
      !Number.isFinite(x) || x < 0 || x > 1 || !Number.isFinite(y)) {
      throw new ConvexError("Position de lecture invalide.");
    }

    const targetId = chapter.seriesId ?? publicationId;
    const existing = await bookmark(ctx, userId, targetId);
    if (existing) await ctx.db.patch(existing._id, { progress });
    else await ctx.db.insert("comicReadingProgress", { userId, targetId, progress });
  },
});

export const removeUser = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const settings = await preference(ctx, userId);
    if (settings) await ctx.db.delete(settings._id);
    const batch = await ctx.db.query("comicReadingProgress")
      .withIndex("by_user_and_target", (q) => q.eq("userId", userId))
      .take(256);
    await Promise.all(batch.map((row) => ctx.db.delete(row._id)));
    if (batch.length === 256) await ctx.scheduler.runAfter(0, internal.comicReading.removeUser, { userId });
  },
});
