import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { publicChapterCount, publicSeriesChapters } from "./visibility";

export async function requireComicUser(ctx: QueryCtx) {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user) throw new ConvexError("Connectez-vous pour continuer.");
  return user;
}

export function authorName(name: string) {
  return name.trim().slice(0, 120) || "Membre Trame";
}

export function normalizeSearchText(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/œ/g, "oe").replace(/æ/g, "ae")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export async function ensureCreator(ctx: MutationCtx, userId: string, userName: string) {
  const creator = await ctx.db.query("creators")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();
  const name = authorName(userName);
  const searchText = normalizeSearchText(name);
  if (!creator) return ctx.db.insert("creators", { userId, name, searchText });
  if (creator.name !== name || creator.searchText !== searchText) await ctx.db.patch(creator._id, { name, searchText });
  return creator._id;
}

export function comicText(value: string, maximum: number, label: string, required = false) {
  const text = value.trim();
  if (text.length > maximum || (required && !text)) {
    throw new ConvexError(`${label} doit contenir ${required ? "de 1 à" : "au maximum"} ${maximum} caractères.`);
  }
  return text;
}

type FirstChapterSeries = Pick<Doc<"series">,
  "ownerId" | "title" | "description" | "slug" | "genre" | "cover" | "coverIsPrivate" | "privateChapterCount" | "lastPublishedAt"
> & {
  creatorId: Id<"creators">;
};

export function createSeriesForFirstChapter(ctx: MutationCtx, series: FirstChapterSeries) {
  return ctx.db.insert("series", { ...series, searchText: normalizeSearchText(series.title), chapterCount: 1, likeCount: 0 });
}

export function publicationCover(ctx: QueryCtx, publication: Doc<"publications">) {
  const cover = publication.cover ?? publication.pages[0];
  return cover ? ctx.storage.getUrl(cover) : null;
}

export async function publicationCard(ctx: QueryCtx, publication: Doc<"publications">) {
  const [creator, cover, series] = await Promise.all([
    ctx.db.get(publication.creatorId),
    publicationCover(ctx, publication),
    publication.seriesId ? ctx.db.get(publication.seriesId) : null,
  ]);
  return {
    _id: publication._id,
    title: publication.title,
    genre: publication.genre,
    description: publication.description,
    publishedAt: publication._creationTime,
    creator: { _id: publication.creatorId, name: creator?.name ?? "Membre Trame" },
    series: series ? { _id: series._id, title: series.title, chapter: publication.chapter } : null,
    cover,
    pageCount: publication.pages.length,
    likeCount: publication.likeCount,
    commentCount: publication.commentCount,
  };
}

export function publicCreatorSeries(ctx: QueryCtx, creatorId: Id<"creators">) {
  return ctx.db.query("series")
    .withIndex("by_creator_and_last_publication", (q) => q.eq("creatorId", creatorId).gt("lastPublishedAt", undefined))
    .order("desc");
}

export async function seriesCover(ctx: QueryCtx, series: Doc<"series">) {
  if (!series.coverIsPrivate) return series.cover ? ctx.storage.getUrl(series.cover) : null;
  const chapter = await publicSeriesChapters(ctx, series._id).first();
  return chapter ? publicationCover(ctx, chapter) : null;
}

export async function seriesCard(ctx: QueryCtx, series: Doc<"series">) {
  const [creator, cover] = await Promise.all([
    series.creatorId ? ctx.db.get(series.creatorId) : null,
    seriesCover(ctx, series),
  ]);
  return {
    _id: series._id,
    title: series.title,
    genre: series.genre,
    description: series.description,
    chapterCount: publicChapterCount(series),
    likeCount: series.likeCount,
    creator: creator ? { _id: creator._id, name: creator.name } : null,
    cover,
  };
}

export async function creatorRelationship(ctx: QueryCtx, creatorId: Id<"creators">, userId: string) {
  return ctx.db.query("creatorFollows")
    .withIndex("by_creator_and_user", (q) => q.eq("creatorId", creatorId).eq("userId", userId))
    .unique();
}

export function publicationLike(ctx: QueryCtx, publicationId: Id<"publications">, userId: string) {
  return ctx.db.query("publicationLikes")
    .withIndex("by_publication_and_user", (q) => q.eq("publicationId", publicationId).eq("userId", userId))
    .unique();
}

export function seriesLike(ctx: QueryCtx, seriesId: Id<"series">, userId: string) {
  return ctx.db.query("seriesLikes")
    .withIndex("by_series_and_user", (q) => q.eq("seriesId", seriesId).eq("userId", userId))
    .unique();
}

export async function chapterSeries(ctx: QueryCtx, id: string, ownerId: string) {
  const seriesId = ctx.db.normalizeId("series", id);
  const series = seriesId && await ctx.db.get(seriesId);
  return series && series.ownerId === ownerId ? series : null;
}
