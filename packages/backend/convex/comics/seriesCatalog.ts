import { v, type Infer } from "convex/values";
import { stream } from "convex-helpers/server/stream";
import { tagsForSeries, type SeriesTag } from "../../series-tags";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import schema from "../schema";
import { normalizeSearchText } from "./creatorProfile";
import { getViewCounter } from "./views";
import { publicChapterCount } from "./visibility";

export const seriesSort = v.union(
  v.literal("recentes"), v.literal("anciennes"), v.literal("vues"),
  v.literal("suivies"), v.literal("chapitres"), v.literal("titre"),
);

const sortIndexes = {
  recentes: "publication", anciennes: "publication", vues: "views",
  suivies: "follows", chapitres: "chapters", titre: "title",
} as const;

export function rankedSeries(ctx: QueryCtx, sort: Infer<typeof seriesSort>, tags: SeriesTag[], webtoon?: boolean, excludedTags: SeriesTag[] = []) {
  // Les anciennes entrées par tag restent utilisables avant même la reprise du catalogue.
  const catalog = tags.length > 1 || excludedTags.length ? stream(ctx.db, schema).query("seriesCatalog") : ctx.db.query("seriesCatalog");
  const tagKey = tags[0];
  const index = sortIndexes[sort];
  const items = webtoon === undefined
    ? catalog.withIndex(`by_tags_and_${index}`, (q) => q.eq("tagKey", tagKey))
    : catalog.withIndex(`by_format_${index}`, (q) => q.eq("webtoon", webtoon || undefined).eq("tagKey", tagKey));
  const ordered = items.order(sort === "anciennes" || sort === "titre" ? "asc" : "desc");
  if (!("map" in ordered)) return ordered;
  // Sans tag requis, l’entrée globale du catalogue fournit l’ordre et le curseur.
  // Vérifier les deux listes avant de remplir la page.
  return ordered.map(async ({ seriesId, viewCount }) => {
    const series = await ctx.db.get(seriesId);
    if (!series) return null;
    const assigned = new Set(tagsForSeries(series));
    if (excludedTags.some(tag => assigned.has(tag)) || !tags.every(tag => assigned.has(tag))) return null;
    return { seriesId, viewCount, series };
  });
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
    webtoon: series.webtoon,
    seriesCreatedAt: series._creationTime,
    lastPublishedAt: series.lastPublishedAt,
    viewCount: views?.count ?? 0,
    likeCount: series.likeCount,
    chapterCount: publicChapterCount(series),
    titleKey: titleKey(series.title),
    // Pour les titres équivalents, la dernière publication reste prioritaire.
    titleTieBreak: [-series.lastPublishedAt, -series._creationTime],
  };
  const keys = new Set<string | undefined>([undefined, ...tagsForSeries(series)]);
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
