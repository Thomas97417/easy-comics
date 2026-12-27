import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { mergedStream, stream } from "convex-helpers/server/stream";
import type { Doc, Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { bookmark, completion } from "./comicReading";
import { legacyThrough, libraryShelf, pastVisit } from "./comics/library";
import { publicationCover, seriesCover, seriesFollow } from "./comics/shared";
import { nextPublicChapter, publicChapterCount, publicSeriesChapters } from "./comics/visibility";
import schema from "./schema";

const empty = { page: [], isDone: true, continueCursor: "" };

async function seriesRow(ctx: QueryCtx, seriesId: Id<"series">, saved: Doc<"comicReadingProgress"> | null, finished: boolean) {
  const current = saved && !saved.completedThrough ? await ctx.db.get(saved.progress.publicationId) : null;
  const through = saved && completion(saved, current);
  if (finished && !through) return null;
  const next = through && await nextPublicChapter(ctx, seriesId, through);
  if (finished && next) return null;
  const series = await ctx.db.get(seriesId);
  if (!series || publicChapterCount(series) < 1) return null;
  const resume = next || (!through && current?.seriesId === seriesId && !current.isPrivate && current.pages.length ? current : null);
  const chapter = resume ?? await publicSeriesChapters(ctx, seriesId).first();
  if (!chapter?.pages.length) return null;
  return {
    seriesId, title: series.title, webtoon: series.webtoon, chapterCount: publicChapterCount(series),
    cover: await seriesCover(ctx, series, "card") ?? await publicationCover(ctx, chapter, "card"),
    publicationId: chapter._id, chapter: chapter.chapter ?? 1, resume: !!resume, finished: !!through && !next,
  };
}

export const list = query({
  args: {
    shelf: v.union(libraryShelf, v.literal("finished"), v.literal("following")),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, { shelf, paginationOpts }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return empty;
    const userId = user._id;
    if (shelf !== "finished" && shelf !== "following" && shelf !== "later" && shelf !== "favorite") {
      if ((await ctx.db.get(shelf))?.userId !== userId) return empty;
    }
    const rows = shelf === "finished"
      ? ctx.db.query("comicReadingProgress").withIndex("by_user_and_update", q => q.eq("userId", userId))
      : shelf === "following"
        ? ctx.db.query("seriesLikes").withIndex("by_user", q => q.eq("userId", userId))
        : ctx.db.query("comicLibraryItems").withIndex("by_user_and_shelf", q => q.eq("userId", userId).eq("shelf", shelf));
    const result = await rows.order("desc").paginate(paginationOpts);
    const page = await Promise.all(result.page.map(async row => {
      if ("targetId" in row) {
        const id = ctx.db.normalizeId("series", row.targetId);
        return id && seriesRow(ctx, id, row, true);
      }
      return seriesRow(ctx, row.seriesId, await bookmark(ctx, userId, row.seriesId), false);
    }));
    return { ...result, page: page.filter(item => item !== null) };
  },
});

async function chapterRow(ctx: QueryCtx, chapter: Doc<"publications"> | null, date?: number) {
  if (!chapter?.pages.length || chapter.isPrivate) return null;
  const series = chapter.seriesId && await ctx.db.get(chapter.seriesId);
  if (chapter.seriesId && (!series || publicChapterCount(series) < 1)) return null;
  return {
    seriesId: series?._id, publicationId: chapter._id, chapter: chapter.chapter, webtoon: chapter.webtoon,
    title: series?.title ?? chapter.title, chapterTitle: chapter.title, date: date ?? chapter._creationTime,
    cover: await publicationCover(ctx, chapter, "card"),
  };
}

export const history = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return empty;
    const db = stream(ctx.db, schema);
    const recent = db.query("comicReadingProgress").withIndex("by_user_and_update", q => q.eq("userId", user._id)).order("desc");
    const past = db.query("comicReadingHistory").withIndex("by_user_and_update", q => q.eq("userId", user._id)).order("desc");
    const visits = mergedStream<Doc<"comicReadingProgress"> | Doc<"comicReadingHistory">>(
      [recent, past], ["updatedAt", "_creationTime", "_id"],
    );
    return visits.map(async visit => {
      const id = "progress" in visit ? visit.progress.publicationId : visit.publicationId;
      return chapterRow(ctx, await ctx.db.get(id), visit.updatedAt ?? visit._creationTime);
    }).paginate({ ...paginationOpts, maximumRowsRead: 64 });
  },
});

// La lecture d'une notification et celle d'un chapitre sont indépendantes.
// Inclure les parutions depuis le premier suivi ou la première lecture, une fois par série.
export const unread = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return empty;
    const userId = user._id;
    const db = stream(ctx.db, schema);
    const readings = db.query("comicReadingProgress").withIndex("by_user", q => q.eq("userId", userId)).order("desc");
    const follows = db.query("seriesLikes").withIndex("by_user", q => q.eq("userId", userId)).order("desc");
    const sources = mergedStream<Doc<"comicReadingProgress"> | Doc<"seriesLikes">>(
      [readings, follows], ["_creationTime", "_id"],
    ).map(async row => {
      if ("seriesId" in row) {
        if (await bookmark(ctx, userId, row.seriesId)) return null;
        return { seriesId: row.seriesId, since: row._creationTime, current: null, through: 0 };
      }
      const seriesId = ctx.db.normalizeId("series", row.targetId);
      if (!seriesId) return null;
      const follow = await seriesFollow(ctx, seriesId, userId);
      const since = Math.min(row._creationTime, follow?._creationTime ?? Infinity);
      return { seriesId, since, current: row.progress.publicationId, through: await legacyThrough(ctx, row) };
    });
    return sources.flatMap(async ({ seriesId, since, current, through }) => {
      const chapters = db.query("publications").withIndex("by_series_and_visibility", q =>
        q.eq("seriesId", seriesId).eq("isPrivate", undefined).gt("_creationTime", since)).order("desc");
      return chapters.map(async chapter => {
        if (chapter._id === current || (chapter.chapter ?? 0) <= through || await pastVisit(ctx, userId, chapter._id)) return null;
        return chapterRow(ctx, chapter);
      });
    }, ["seriesId", "isPrivate", "_creationTime", "_id"]).paginate({ ...paginationOpts, maximumRowsRead: 64 });
  },
});
