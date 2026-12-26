import { defineTable } from "convex/server";
import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export const readingTarget = v.union(v.id("series"), v.id("publications"));
export const readingMode = v.union(v.literal("page"), v.literal("spread"), v.literal("scroll"));
export const readingProgress = v.object({
  publicationId: v.id("publications"),
  index: v.number(),
  mode: readingMode,
  zoom: v.number(),
  x: v.number(),
  y: v.number(),
});

export const readingTables = {
  episodeStats: defineTable({
    publicationId: v.id("publications"),
    started: v.number(),
    halfway: v.number(),
    finished: v.number(),
  }).index("by_publication", ["publicationId"]),
  comicReadingPreferences: defineTable({
    userId: v.string(),
    mode: readingMode,
  }).index("by_user", ["userId"]),
  comicReadingProgress: defineTable({
    userId: v.string(),
    targetId: readingTarget,
    progress: readingProgress,
    milestone: v.optional(v.number()),
    // null pour les lectures en cours, absent sur les anciens marque-pages.
    completedThrough: v.optional(v.union(v.number(), v.null())),
    // Dernier chapitre connu avant l’arrivée de l’historique détaillé.
    legacyThrough: v.optional(v.number()),
    nextWasAvailable: v.optional(v.boolean()),
    updatedAt: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_publication", ["progress.publicationId"])
    .index("by_user_and_target", ["userId", "targetId"])
    .index("by_user_and_update", ["userId", "updatedAt"]),
};

// Une lecture commence quand le marque-page de la série change de chapitre.
// Reprendre ou remonter dans le même chapitre ne compte pas une seconde fois.
export async function recordEpisodeProgress(
  ctx: MutationCtx, chapter: Doc<"publications">, previous: Doc<"comicReadingProgress"> | null,
  { index, y }: Doc<"comicReadingProgress">["progress"], finished: boolean,
) {
  const pages = chapter.pageInfo;
  if (!chapter.webtoon || !pages?.[index]) return;
  const before = previous?.progress.publicationId === chapter._id ? previous.milestone ?? 0 : 0;
  if (before === 3) return before;
  const total = pages.reduce((height, part) => height + part.height, 0);
  const offset = pages.slice(0, index).reduce((height, part) => height + part.height, 0);
  const position = offset + Math.min(1, y) * pages[index].height;
  const milestone = finished ? 3 : position >= total / 2 ? 2 : 1;
  if (milestone <= before) return before;
  const stats = await ctx.db.query("episodeStats")
    .withIndex("by_publication", (q) => q.eq("publicationId", chapter._id)).unique();
  const counts = {
    started: (stats?.started ?? 0) + Number(!before),
    halfway: (stats?.halfway ?? 0) + Number(before < 2 && milestone >= 2),
    finished: (stats?.finished ?? 0) + Number(finished),
  };
  if (stats) await ctx.db.patch(stats._id, counts);
  else await ctx.db.insert("episodeStats", { publicationId: chapter._id, ...counts });
  return milestone;
}
