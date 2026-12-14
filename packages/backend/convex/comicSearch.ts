import { v } from "convex/values";
import { maxComicTitleLength } from "../comic-file";
import { query } from "./_generated/server";
import { publicChapterCount } from "./comics/visibility";

const groupSize = 4;
const candidateLimit = 12;

function words(value: string) {
  return value.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function foldAccents(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "");
}

export const suggestions = query({
  args: { text: v.string() },
  handler: async (ctx, { text }) => {
    // Convex accepte au plus 16 termes par recherche.
    const terms = words(text.slice(0, maxComicTitleLength)).slice(0, 16);
    if (!terms.length) return { series: [], chapters: [], creators: [] };
    const search = terms.join(" ");
    const prefixes = terms.map(foldAccents);
    // L’index classe aussi les résultats qui ne contiennent qu’un seul des mots.
    function matches(value: string) {
      const tokens = words(value).map(foldAccents);
      return prefixes.every((prefix) => tokens.some((word) => word.startsWith(prefix)));
    }

    const [series, chapters, creators] = await Promise.all([
      ctx.db.query("series")
        .withSearchIndex("search_title", (q) => q.search("title", search))
        .filter((q) => q.neq(q.field("lastPublishedAt"), undefined))
        .take(candidateLimit),
      ctx.db.query("publications")
        .withSearchIndex("search_title", (q) => q.search("title", search).eq("isPrivate", undefined))
        .take(candidateLimit),
      ctx.db.query("creators")
        .withSearchIndex("search_name", (q) => q.search("name", search))
        .take(candidateLimit),
    ]);

    const visibleSeries = series.filter((entry) => entry.creatorId && publicChapterCount(entry) > 0 && matches(entry.title));
    const [albums, publications, profiles] = await Promise.all([
      Promise.all(visibleSeries.slice(0, groupSize).map(async ({ _id, title, creatorId }) => {
        const creator = creatorId && await ctx.db.get(creatorId);
        return { _id, title, creator: creator?.name };
      })),
      Promise.all(chapters.filter((entry) => matches(entry.title)).slice(0, groupSize).map(async ({ _id, title, seriesId, chapter }) => {
        const parent = seriesId && await ctx.db.get(seriesId);
        return { _id, title, chapter, series: parent?.title };
      })),
      Promise.all(creators.filter((entry) => matches(entry.name)).map(async ({ _id, name }) => {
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
