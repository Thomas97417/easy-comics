import { v } from "convex/values";
import { maxComicTitleLength } from "../comic-file";
import { internal } from "./_generated/api";
import { internalMutation, query, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { normalizeSearchText, publicationCover, seriesCard } from "./comics/shared";
import { publicChapterCount } from "./comics/visibility";
import { r2 } from "./r2";

const groupSize = 4;
const candidateLimit = 12;

async function creatorAvatar(ctx: QueryCtx, userId: string) {
  const image = (await authComponent.getAnyUserById(ctx, userId))?.image;
  if (!image) return null;
  if (/^https?:\/\//i.test(image)) return image;

  // Ne signer que les avatars déposés dans le dossier du créateur.
  const prefix = `avatars/${userId}/`;
  if (!image.startsWith(prefix) || !/^[\w-]+$/.test(image.slice(prefix.length))) return null;
  return (await r2.getMetadata(ctx, image))?.url ?? null;
}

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
      Promise.all(visibleSeries.slice(0, groupSize).map(async (entry) => {
        const { _id, title, creator, cover } = await seriesCard(ctx, entry);
        return { _id, title, creator: creator?.name, cover };
      })),
      Promise.all(chapters.filter(matches).slice(0, groupSize).map(async (entry) => {
        const { _id, title, seriesId, chapter } = entry;
        const [parent, cover] = await Promise.all([
          seriesId && ctx.db.get(seriesId),
          publicationCover(ctx, entry),
        ]);
        return { _id, title, chapter, series: parent?.title, cover };
      })),
      Promise.all(creators.filter(matches).map(async ({ _id, name, userId }) => {
        const latest = await ctx.db.query("publications")
          .withIndex("by_creator_and_visibility", (q) => q.eq("creatorId", _id).eq("isPrivate", undefined))
          .order("desc").first();
        return latest ? { _id, name, userId, chapter: latest.title } : null;
      })),
    ]);
    const visibleProfiles = profiles.filter((entry) => entry !== null).slice(0, groupSize);
    return {
      series: albums,
      chapters: publications,
      creators: await Promise.all(visibleProfiles.map(async ({ userId, ...profile }) => ({
        ...profile,
        avatar: await creatorAvatar(ctx, userId).catch(() => null),
      }))),
    };
  },
});
