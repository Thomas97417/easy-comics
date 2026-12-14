import { v } from "convex/values";
import { maxComicTitleLength } from "../comic-file";
import { internal } from "./_generated/api";
import { internalMutation, query } from "./_generated/server";
import { normalizeSearchText } from "./comics/shared";
import { publicChapterCount } from "./comics/visibility";

const groupSize = 4;
const candidateLimit = 12;

export const backfill = internalMutation({
  args: {
    table: v.optional(v.union(v.literal("series"), v.literal("publications"), v.literal("creators"))),
    cursor: v.optional(v.string()),
  },
  handler: async (ctx, { table = "series", cursor }) => {
    const result = await ctx.db.query(table).paginate({ cursor: cursor ?? null, numItems: 32 });
    for (const entry of result.page) {
      const searchText = normalizeSearchText("name" in entry ? entry.name : entry.title);
      if (entry.searchText !== searchText) await ctx.db.patch(entry._id, { searchText });
    }
    if (!result.isDone) {
      await ctx.scheduler.runAfter(0, internal.comicSearch.backfill, { table, cursor: result.continueCursor });
    } else if (table !== "creators") {
      await ctx.scheduler.runAfter(0, internal.comicSearch.backfill, {
        table: table === "series" ? "publications" : "creators",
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
        .withSearchIndex("search_text", (q) => q.search("searchText", search))
        .filter((q) => q.neq(q.field("lastPublishedAt"), undefined))
        .take(candidateLimit),
      ctx.db.query("publications")
        .withSearchIndex("search_text", (q) => q.search("searchText", search).eq("isPrivate", undefined))
        .take(candidateLimit),
      ctx.db.query("creators")
        .withSearchIndex("search_text", (q) => q.search("searchText", search))
        .take(candidateLimit),
    ]);

    const visibleSeries = series.filter((entry) => entry.creatorId && publicChapterCount(entry) > 0 && matches(entry));
    const [albums, publications, profiles] = await Promise.all([
      Promise.all(visibleSeries.slice(0, groupSize).map(async ({ _id, title, creatorId }) => {
        const creator = creatorId && await ctx.db.get(creatorId);
        return { _id, title, creator: creator?.name };
      })),
      Promise.all(chapters.filter(matches).slice(0, groupSize).map(async ({ _id, title, seriesId, chapter }) => {
        const parent = seriesId && await ctx.db.get(seriesId);
        return { _id, title, chapter, series: parent?.title };
      })),
      Promise.all(creators.filter(matches).map(async ({ _id, name }) => {
        const latest = await ctx.db.query("publications")
          .withIndex("by_creator_and_visibility", (q) => q.eq("creatorId", _id).eq("isPrivate", undefined))
          .order("desc").first();
        return latest ? { _id, name, chapter: latest.title } : null;
      })),
    ]);
    return {
      series: albums,
      chapters: publications,
      creators: profiles.filter((entry) => entry !== null).slice(0, groupSize),
    };
  },
});
