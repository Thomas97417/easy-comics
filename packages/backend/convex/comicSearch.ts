import { v } from "convex/values";
import { maxComicTitleLength } from "../comic-file";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, query, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { isOwnedAvatar } from "./comics/avatarSync";
import { normalizeSearchText, publicationCover, seriesCard } from "./comics/shared";
import { creatorSearchFields, publicChapterCount, publicSeriesChapters } from "./comics/visibility";
import { r2 } from "./r2";

const groupSize = 4;
const candidateLimit = 12;

async function creatorAvatar(ctx: QueryCtx, { userId, searchAvatar }: Doc<"creators">) {
  if (searchAvatar !== undefined) return searchAvatar ? ctx.storage.getUrl(searchAvatar) : null;
  // Pendant la génération et pour les anciens profils, conserver la photo d’origine.
  const image = (await authComponent.getAnyUserById(ctx, userId))?.image;
  if (!image) return null;
  if (/^https?:\/\//i.test(image)) return image;

  if (!isOwnedAvatar(userId, image)) return null;
  return (await r2.getMetadata(ctx, image))?.url ?? null;
}

export const backfill = internalMutation({
  args: {
    table: v.optional(v.union(v.literal("series"), v.literal("publications"), v.literal("creators"))),
    cursor: v.optional(v.string()),
    skipPublications: v.optional(v.boolean()),
  },
  handler: async (ctx, { table = "series", cursor, skipPublications }) => {
    const result = await ctx.db.query(table).paginate({ cursor: cursor ?? null, numItems: 32 });
    for (const entry of result.page) {
      const searchText = normalizeSearchText("name" in entry ? entry.name : entry.title);
      if ("name" in entry) {
        const fields = await creatorSearchFields(ctx, entry._id);
        if (entry.searchText !== searchText || entry.isSearchable !== fields.isSearchable ||
          entry.latestPublicChapterTitle !== fields.latestPublicChapterTitle) {
          await ctx.db.patch(entry._id, { searchText, ...fields });
        }
      } else if ("chapterCount" in entry) {
        const isSearchable = !!entry.creatorId && entry.lastPublishedAt !== undefined && publicChapterCount(entry) > 0
          && !!(await publicSeriesChapters(ctx, entry._id).first());
        if (entry.searchText !== searchText || entry.isSearchable !== isSearchable) {
          await ctx.db.patch(entry._id, { searchText, isSearchable });
        }
      } else if (entry.searchText !== searchText) {
        await ctx.db.patch(entry._id, { searchText });
      }
    }
    if (!result.isDone) {
      await ctx.scheduler.runAfter(0, internal.comicSearch.backfill, { table, cursor: result.continueCursor, skipPublications });
    } else if (table !== "creators") {
      await ctx.scheduler.runAfter(0, internal.comicSearch.backfill, {
        table: table === "series" && !skipPublications ? "publications" : "creators",
      });
    }
  },
});

export const suggestions = query({
  args: { text: v.string() },
  handler: async (ctx, { text }) => {
    const normalized = normalizeSearchText(text.slice(0, maxComicTitleLength));
    if (!normalized) return { series: [], chapters: [], creators: [] };
    // Convex accepte au plus 16 termes par recherche.
    const prefixes = normalized.split(" ", 16);
    const search = prefixes.join(" ");

    // L’index classe aussi les résultats qui ne contiennent qu’un seul des mots.
    function matches({ searchText }: { searchText?: string }) {
      const tokens = searchText?.split(" ") ?? [];
      return prefixes.every((prefix) => tokens.some((word) => word.startsWith(prefix)));
    }

    const [series, chapters, creators] = await Promise.all([
      ctx.db.query("series")
        .withSearchIndex("search_text", (q) => q.search("searchText", search).eq("isSearchable", true))
        .take(candidateLimit),
      ctx.db.query("publications")
        .withSearchIndex("search_text", (q) => q.search("searchText", search).eq("isPrivate", undefined))
        .take(candidateLimit),
      ctx.db.query("creators")
        .withSearchIndex("search_text", (q) => q.search("searchText", search).eq("isSearchable", true))
        .take(candidateLimit),
    ]);

    const [albums, publications, profiles] = await Promise.all([
      Promise.all(series.filter(matches).slice(0, groupSize).map(async (entry) => {
        const { _id, title, creator, cover } = await seriesCard(ctx, entry, "search");
        return { _id, title, webtoon: entry.webtoon, creator: creator?.name, cover };
      })),
      Promise.all(chapters.filter(matches).slice(0, groupSize).map(async (entry) => {
        const { _id, title, seriesId, chapter } = entry;
        const [parent, cover] = await Promise.all([
          seriesId && ctx.db.get(seriesId),
          publicationCover(ctx, entry, "search"),
        ]);
        return { _id, title, webtoon: entry.webtoon, chapter, series: parent?.title, cover };
      })),
      Promise.all(creators.filter(matches).slice(0, groupSize).map(async (creator) => ({
        _id: creator._id, name: creator.name, chapter: creator.latestPublicChapterTitle,
        avatar: await creatorAvatar(ctx, creator).catch(() => null),
      }))),
    ]);
    return { series: albums, chapters: publications, creators: profiles };
  },
});
