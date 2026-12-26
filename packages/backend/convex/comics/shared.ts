import { fileUrl } from "../files/storage";
import { ConvexError } from "convex/values";
import { tagsForSeries } from "../../series-tags";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { syncAvatar } from "./avatarSync";
import { authorName, creatorByUser, creatorNameFields, normalizeSearchText, syncCreatorName } from "./creatorProfile";
import { publicChapterCount, publicSeriesChapters } from "./visibility";

export { authorName, normalizeSearchText };

export async function requireComicUser(ctx: QueryCtx) {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user) throw new ConvexError("Connectez-vous pour continuer.");
  return user;
}

export async function ensureCreator(ctx: MutationCtx, userId: string, userName: string) {
  const creator = await creatorByUser(ctx, userId);
  const expected = creatorNameFields(userName);
  if (creator && creator.name === expected.name && creator.searchText === expected.searchText) return creator._id;

  // Le nom a pu changer pendant l’envoi des planches.
  const user = await authComponent.getAnyUserById(ctx, userId);
  const currentName = user?.name ?? userName;
  if (creator) {
    await syncCreatorName(ctx, creator, currentName);
    return creator._id;
  }
  const _id = await ctx.db.insert("creators", { userId, ...creatorNameFields(currentName), isSearchable: false });
  await syncAvatar(ctx, { _id, userId }, user?.image);
  return _id;
}

export function comicText(value: string, maximum: number, label: string, required = false) {
  const text = value.trim();
  if (text.length > maximum || (required && !text)) {
    throw new ConvexError(`${label} doit contenir ${required ? "de 1 à" : "au maximum"} ${maximum} caractères.`);
  }
  return text;
}

type FirstChapterSeries = Pick<Doc<"series">,
  "ownerId" | "title" | "description" | "slug" | "genre" | "tags" | "cover" | "cardThumbnail" | "searchThumbnail"
  | "webtoon" | "coverIsPrivate" | "privateChapterCount" | "lastPublishedAt"
> & {
  creatorId: Id<"creators">;
};

export function createSeriesForFirstChapter(ctx: MutationCtx, series: FirstChapterSeries) {
  return ctx.db.insert("series", {
    ...series, searchText: normalizeSearchText(series.title), chapterCount: 1, likeCount: 0,
    isSearchable: series.lastPublishedAt !== undefined && !series.privateChapterCount,
  });
}

type CoverSize = "original" | "card" | "search";

export function coverSource(entry: Doc<"series"> | Doc<"publications">, size: CoverSize = "original") {
  if (size === "search" && entry.searchThumbnail) return entry.searchThumbnail;
  if (size !== "original" && entry.cardThumbnail) return entry.cardThumbnail;
  return entry.cover ?? ("pages" in entry ? entry.pages[0] : undefined);
}

export function publicationCover(ctx: QueryCtx, publication: Doc<"publications">, size: CoverSize = "original") {
  const cover = coverSource(publication, size);
  return cover ? fileUrl(ctx, cover, true) : null;
}

export async function publicationCard(ctx: QueryCtx, publication: Doc<"publications">, detail = false) {
  const [creator, cover, series] = await Promise.all([
    ctx.db.get(publication.creatorId),
    publicationCover(ctx, publication, detail ? "original" : "card"),
    publication.seriesId ? ctx.db.get(publication.seriesId) : null,
  ]);
  return {
    _id: publication._id,
    webtoon: publication.webtoon,
    season: publication.season,
    title: publication.title,
    genre: publication.genre,
    description: publication.description,
    publishedAt: publication._creationTime,
    creator: { _id: publication.creatorId, name: creator?.name ?? "Membre Trame" },
    series: series ? {
      _id: series._id, title: series.title, chapter: publication.chapter,
      likeCount: series.likeCount, follows: series.followCount ?? series.likeCount,
    } : null,
    cover,
    featureCover: !detail && publication.cardThumbnail ? await publicationCover(ctx, publication) : cover,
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

export async function seriesCover(ctx: QueryCtx, series: Doc<"series">, size: CoverSize = "original") {
  if (series.coverIsPrivate || (!series.cover && publicChapterCount(series) > 0)) {
    const chapter = await publicSeriesChapters(ctx, series._id).first();
    return chapter ? publicationCover(ctx, chapter, size) : null;
  }
  const cover = coverSource(series, size);
  return cover ? fileUrl(ctx, cover, true) : null;
}

export async function seriesCard(ctx: QueryCtx, series: Doc<"series">, size: CoverSize = "card") {
  const [creator, cover] = await Promise.all([
    series.creatorId ? ctx.db.get(series.creatorId) : null,
    seriesCover(ctx, series, size),
  ]);
  return {
    _id: series._id,
    webtoon: series.webtoon,
    releaseInfo: series.releaseInfo,
    title: series.title,
    genre: series.tags ? series.tags[0] : series.genre,
    tags: tagsForSeries(series),
    description: series.description,
    lastPublishedAt: series.lastPublishedAt,
    chapterCount: publicChapterCount(series),
    publicPageCount: series.publicPageCount,
    likeCount: series.likeCount,
    creator: creator ? { _id: creator._id, name: creator.name } : null,
    cover,
    featureCover: size === "card" && (series.cardThumbnail || series.coverIsPrivate) ? await seriesCover(ctx, series) : cover,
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

export function seriesFollow(ctx: QueryCtx, seriesId: Id<"series">, userId: string) {
  return ctx.db.query("seriesLikes")
    .withIndex("by_series_and_user", (q) => q.eq("seriesId", seriesId).eq("userId", userId))
    .unique();
}

export async function seriesRelationship(ctx: QueryCtx, seriesId: Id<"series">, userId: string) {
  const [follow, heart] = await Promise.all([
    seriesFollow(ctx, seriesId, userId),
    ctx.db.query("seriesHearts")
      .withIndex("by_series_and_user", q => q.eq("seriesId", seriesId).eq("userId", userId)).unique(),
  ]);
  return { follow, heart, liked: !!heart || (!!follow && !follow.separateLike) };
}

export function findProjectByDraft(ctx: QueryCtx, ownerId: string, draftKey: string) {
  return ctx.db.query("comicProjects")
    .withIndex("by_owner_and_draft", (q) => q.eq("ownerId", ownerId).eq("draftKey", draftKey))
    .unique();
}

export async function chapterSeries(ctx: QueryCtx, id: string, ownerId: string) {
  const seriesId = ctx.db.normalizeId("series", id);
  const series = seriesId && await ctx.db.get(seriesId);
  return series && series.ownerId === ownerId ? series : null;
}
