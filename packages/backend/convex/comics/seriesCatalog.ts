import { v, type Infer } from "convex/values";
import { maxSeriesTags, tagsForSeries, type SeriesTag } from "../../series-tags";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { normalizeSearchText } from "./creatorProfile";
import { getViewCounter } from "./views";
import { publicChapterCount } from "./visibility";

export const seriesSort = v.union(
  v.literal("recentes"), v.literal("anciennes"), v.literal("vues"),
  v.literal("suivies"), v.literal("chapitres"), v.literal("titre"),
);

export function rankedSeries(ctx: QueryCtx, sort: Infer<typeof seriesSort>, tags: SeriesTag[]) {
  const catalog = ctx.db.query("seriesCatalog");
  const tagKey = [...tags].sort().join(",") || undefined;
  switch (sort) {
    case "recentes":
    case "anciennes":
      return catalog.withIndex("by_tags_and_publication", (q) => q.eq("tagKey", tagKey))
        .order(sort === "recentes" ? "desc" : "asc");
    case "vues": return catalog.withIndex("by_tags_and_views", (q) => q.eq("tagKey", tagKey)).order("desc");
    case "suivies": return catalog.withIndex("by_tags_and_follows", (q) => q.eq("tagKey", tagKey)).order("desc");
    case "chapitres": return catalog.withIndex("by_tags_and_chapters", (q) => q.eq("tagKey", tagKey)).order("desc");
    case "titre": return catalog.withIndex("by_tags_and_title", (q) => q.eq("tagKey", tagKey)).order("asc");
  }
}

// Une entrée sans filtre et une par combinaison de tags (8 au maximum).
// Chaque tri peut ainsi paginer les résultats exacts, même pour des tags rares.
function catalogKeys(tags: SeriesTag[]) {
  const keys: (string | undefined)[] = [undefined];
  for (const tag of tags.slice(0, maxSeriesTags).sort()) {
    keys.push(...keys.map((key) => key ? `${key},${tag}` : tag));
  }
  return keys;
}

function titleKey(title: string) {
  // Préfixer chaque nombre par sa longueur pour placer « Tome 2 » avant « Tome 10 ».
  return normalizeSearchText(title).replace(/\d+/g, (digits) => {
    const number = digits.replace(/^0+(?=\d)/, "");
    return number.length.toString().padStart(3, "0") + number;
  });
}

function catalogEntries(ctx: QueryCtx, seriesId: Id<"series">) {
  return ctx.db.query("seriesCatalog").withIndex("by_series", (q) => q.eq("seriesId", seriesId)).collect();
}

// Seules les séries publiques ont une entrée. Les compteurs et les clés de tri
// sont actualisés dans la transaction qui modifie la série ou son audience.
export async function syncSeriesCatalog(ctx: MutationCtx, seriesId: Id<"series">) {
  const [series, entries] = await Promise.all([ctx.db.get(seriesId), catalogEntries(ctx, seriesId)]);
  if (!series || series.lastPublishedAt === undefined || publicChapterCount(series) < 1) {
    await Promise.all(entries.map((entry) => ctx.db.delete(entry._id)));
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
  const keys = new Set(catalogKeys(tagsForSeries(series)));
  await Promise.all(entries.map((entry) => keys.delete(entry.tagKey)
    ? ctx.db.replace(entry._id, { ...values, tagKey: entry.tagKey })
    : ctx.db.delete(entry._id)));
  await Promise.all([...keys].map((tagKey) => ctx.db.insert("seriesCatalog", { ...values, tagKey })));
}

export async function updateCatalogCount(
  ctx: MutationCtx, seriesId: Id<"series">, counter: { viewCount: number } | { likeCount: number },
) {
  const entries = await catalogEntries(ctx, seriesId);
  if (entries.length) await Promise.all(entries.map((entry) => ctx.db.patch(entry._id, counter)));
  else await syncSeriesCatalog(ctx, seriesId);
}
