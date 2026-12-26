import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { completionAfterRead, legacyFullPage, resumePosition, showsLastPage } from "../reading-position";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { changeChapter, legacyThrough } from "./comics/library";
import { readingMode, readingProgress, readingTarget, recordEpisodeProgress } from "./comics/reading";
import { publicationCover, requireComicUser, seriesCover } from "./comics/shared";
import { nextPublicChapter } from "./comics/visibility";
import { rateLimiter } from "./rateLimits";

function preference(ctx: QueryCtx, userId: string) {
  return ctx.db.query("comicReadingPreferences").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
}

export function bookmark(ctx: QueryCtx, userId: string, targetId: Id<"series"> | Id<"publications">) {
  return ctx.db.query("comicReadingProgress")
    .withIndex("by_user_and_target", (q) => q.eq("userId", userId).eq("targetId", targetId))
    .unique();
}

export function completion(saved: Doc<"comicReadingProgress">, chapter: Doc<"publications"> | null) {
  if (saved.completedThrough !== undefined) return saved.completedThrough ?? undefined;
  if (!chapter?.seriesId || !chapter.chapter || chapter.isPrivate ||
    !legacyFullPage(saved.progress) || !showsLastPage(saved.progress, chapter.pages.length)) return;
  return chapter.chapter;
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
      completedThrough: saved ? completion(saved, chapter) : undefined,
    };
  },
});

async function chapterCard(ctx: QueryCtx, chapter: Doc<"publications"> | null) {
  if (!chapter?.seriesId || chapter.isPrivate || !chapter.pages.length) return null;
  const series = await ctx.db.get(chapter.seriesId);
  if (!series) return null;
  return {
    seriesId: series._id,
    title: series.title,
    cover: await seriesCover(ctx, series, "card") ?? await publicationCover(ctx, chapter, "card"),
    publicationId: chapter._id,
    chapterTitle: chapter.title,
    webtoon: chapter.webtoon,
    publishedAt: chapter._creationTime,
    chapter: chapter.chapter ?? 1,
    // Les numéros des chapitres ne sont pas recalculés après un retrait.
    chapterCount: series.privateChapterCount ? null : series.chapterCount,
    pageCount: chapter.pages.length,
  };
}

async function nextCard(ctx: QueryCtx, id: string, after: number) {
  const seriesId = ctx.db.normalizeId("series", id);
  if (!seriesId || !Number.isSafeInteger(after) || after < 1) return null;
  return chapterCard(ctx, await nextPublicChapter(ctx, seriesId, after));
}

export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db.query("comicReadingProgress")
      .withIndex("by_user_and_update", (q) => q.eq("userId", user._id))
      .order("desc")
      .paginate(paginationOpts);
    const cards = await Promise.all(result.page.map(async (saved) => {
      const { targetId, progress } = saved;
      const chapter = saved.completedThrough ? null : await ctx.db.get(progress.publicationId);
      const completedThrough = completion(saved, chapter);
      const card = completedThrough ? await nextCard(ctx, targetId, completedThrough) : await chapterCard(ctx, chapter);
      if (!card || card.seriesId !== targetId) return null;
      const nextWasAvailable = saved.completedThrough === undefined
        ? card.publishedAt <= (saved.updatedAt ?? saved._creationTime)
        : saved.nextWasAvailable;
      return { ...card, ...resumePosition(progress, completedThrough, nextWasAvailable) };
    }));
    return { ...result, page: cards.filter((card) => card !== null) };
  },
});

// Les positions dans les planches des visiteurs restent dans leur navigateur.
export const chapters = query({
  args: {
    publicationIds: v.array(v.string()),
    includeNext: v.optional(v.boolean()),
    after: v.optional(v.array(v.object({ seriesId: v.string(), chapter: v.number() }))),
  },
  handler: async (ctx, { publicationIds, includeNext, after = [] }) => {
    if (publicationIds.length + after.length > 24) throw new ConvexError("Trop de chapitres demandés.");
    const cards = await Promise.all([
      ...publicationIds.map(async (value) => {
        const id = ctx.db.normalizeId("publications", value);
        const card = id ? await chapterCard(ctx, await ctx.db.get(id)) : null;
        if (!card) return null;
        const next = includeNext ? await nextCard(ctx, card.seriesId, card.chapter) : undefined;
        return { ...card, next };
      }),
      ...after.map(async ({ seriesId, chapter }) => {
        const card = await nextCard(ctx, seriesId, chapter);
        return card && { ...card, next: undefined };
      }),
    ]);
    return cards.filter((card) => card !== null);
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
  args: { expectedUserId: v.string(), progress: readingProgress, reachedEnd: v.optional(v.boolean()) },
  handler: async (ctx, { expectedUserId, progress, reachedEnd }) => {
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
    const finished = !!reachedEnd && showsLastPage(progress, chapter.pages.length);
    const next = finished && chapter.seriesId && chapter.chapter
      ? await nextPublicChapter(ctx, chapter.seriesId, chapter.chapter) : null;
    const status = completionAfterRead(existing, chapter.chapter, finished && !!chapter.seriesId, !!next);
    await changeChapter(ctx, userId, chapter, existing);
    const milestone = await recordEpisodeProgress(ctx, chapter, existing, progress, finished);
    // L'archive et le nouveau marque-page peuvent être écrits à la même milliseconde.
    const updatedAt = Math.max(Date.now(), (existing?.updatedAt ?? 0) + 1);
    const data = { progress, milestone, ...status, updatedAt, legacyThrough: await legacyThrough(ctx, existing) };
    if (existing) await ctx.db.patch(existing._id, data);
    else await ctx.db.insert("comicReadingProgress", { userId, targetId, ...data });
  },
});

export const removeUser = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const settings = await preference(ctx, userId);
    if (settings) await ctx.db.delete(settings._id);
    const batches = await Promise.all([
      ctx.db.query("comicReadingProgress").withIndex("by_user", q => q.eq("userId", userId)).take(128),
      ctx.db.query("comicReadingHistory").withIndex("by_user_and_update", q => q.eq("userId", userId)).take(128),
      ctx.db.query("comicCollections").withIndex("by_user", q => q.eq("userId", userId)).take(128),
      ctx.db.query("comicLibraryItems").withIndex("by_user_and_shelf", q => q.eq("userId", userId)).take(128),
    ]);
    await Promise.all(batches.flat().map(row => ctx.db.delete(row._id)));
    if (batches.some(batch => batch.length === 128)) await ctx.scheduler.runAfter(0, internal.comicReading.removeUser, { userId });
  },
});
