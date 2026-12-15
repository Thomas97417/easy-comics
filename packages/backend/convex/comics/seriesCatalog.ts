import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { normalizeSearchText } from "./creatorProfile";
import { getViewCounter } from "./views";
import { publicChapterCount } from "./visibility";

export const seriesSort = v.union(
  v.literal("recentes"), v.literal("anciennes"), v.literal("vues"),
  v.literal("suivies"), v.literal("chapitres"), v.literal("titre"),
);

export function rankedSeries(ctx: QueryCtx, sort: "vues" | "suivies" | "chapitres" | "titre") {
  const catalog = ctx.db.query("seriesCatalog");
  switch (sort) {
    case "vues": return catalog.withIndex("by_views").order("desc");
    case "suivies": return catalog.withIndex("by_follows").order("desc");
    case "chapitres": return catalog.withIndex("by_chapters").order("desc");
    case "titre": return catalog.withIndex("by_title").order("asc");
  }
}

function titleKey(title: string) {
  // Préfixer chaque nombre par sa longueur pour placer « Tome 2 » avant « Tome 10 ».
  return normalizeSearchText(title).replace(/\d+/g, (digits) => {
    const number = digits.replace(/^0+(?=\d)/, "");
    return number.length.toString().padStart(3, "0") + number;
  });
}

function catalogEntry(ctx: QueryCtx, seriesId: Id<"series">) {
  return ctx.db.query("seriesCatalog").withIndex("by_series", (q) => q.eq("seriesId", seriesId)).unique();
}

// Seules les séries publiques ont une entrée. Les compteurs et les clés de tri
// sont actualisés dans la transaction qui modifie la série ou son audience.
export async function syncSeriesCatalog(ctx: MutationCtx, seriesId: Id<"series">) {
  const [series, entry] = await Promise.all([ctx.db.get(seriesId), catalogEntry(ctx, seriesId)]);
  if (!series || series.lastPublishedAt === undefined || publicChapterCount(series) < 1) {
    if (entry) await ctx.db.delete(entry._id);
    return;
  }
  const views = await getViewCounter(ctx, seriesId);
  const values = {
    seriesId,
    seriesCreatedAt: series._creationTime,
    lastPublishedAt: series.lastPublishedAt,
    viewCount: views?.count ?? 0,
    likeCount: series.likeCount,
    chapterCount: publicChapterCount(series),
    titleKey: titleKey(series.title),
    // Pour les titres équivalents, la dernière publication reste prioritaire.
    titleTieBreak: [-series.lastPublishedAt, -series._creationTime],
  };
  if (entry) await ctx.db.replace(entry._id, values);
  else await ctx.db.insert("seriesCatalog", values);
}

export async function updateCatalogCount(
  ctx: MutationCtx, seriesId: Id<"series">, counter: { viewCount: number } | { likeCount: number },
) {
  const entry = await catalogEntry(ctx, seriesId);
  if (entry) await ctx.db.patch(entry._id, counter);
  else await syncSeriesCatalog(ctx, seriesId);
}
