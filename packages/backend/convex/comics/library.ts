import { defineTable } from "convex/server";
import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export const libraryShelf = v.union(v.literal("later"), v.literal("favorite"), v.id("comicCollections"));

export const libraryTables = {
  comicCollections: defineTable({
    userId: v.string(), name: v.string(),
  }).index("by_user", ["userId"]),
  comicLibraryItems: defineTable({
    userId: v.string(), seriesId: v.id("series"), shelf: libraryShelf,
  })
    .index("by_series", ["seriesId"])
    .index("by_user_and_shelf", ["userId", "shelf"])
    .index("by_user_and_series", ["userId", "seriesId", "shelf"]),
  comicReadingHistory: defineTable({
    userId: v.string(), publicationId: v.id("publications"), updatedAt: v.number(),
  })
    .index("by_publication", ["publicationId"])
    .index("by_user_and_publication", ["userId", "publicationId"])
    .index("by_user_and_update", ["userId", "updatedAt"]),
};

export function libraryItem(ctx: QueryCtx, userId: string, seriesId: Id<"series">, shelf: Doc<"comicLibraryItems">["shelf"]) {
  return ctx.db.query("comicLibraryItems").withIndex("by_user_and_series", q =>
    q.eq("userId", userId).eq("seriesId", seriesId).eq("shelf", shelf)).unique();
}

export function pastVisit(ctx: QueryCtx, userId: string, publicationId: Id<"publications">) {
  return ctx.db.query("comicReadingHistory").withIndex("by_user_and_publication", q =>
    q.eq("userId", userId).eq("publicationId", publicationId)).unique();
}

// Avant l'historique par chapitre, seul le dernier marque-page était conservé.
// Figer cette limite à la première sauvegarde pour garder les nouveaux chapitres sautés.
export async function legacyThrough(ctx: QueryCtx, saved: Doc<"comicReadingProgress"> | null) {
  if (!saved) return 0;
  return saved.legacyThrough ?? saved.completedThrough ?? (await ctx.db.get(saved.progress.publicationId))?.chapter ?? 0;
}

// Le chapitre courant est déjà dans le marque-page, y compris pour les anciennes lectures.
// Archiver seulement au changement de chapitre et conserver une visite par chapitre.
export async function changeChapter(
  ctx: MutationCtx, userId: string, chapter: Doc<"publications">, previous: Doc<"comicReadingProgress"> | null,
) {
  if (!chapter.seriesId || previous?.progress.publicationId === chapter._id) return;
  const later = await libraryItem(ctx, userId, chapter.seriesId, "later");
  if (later) await ctx.db.delete(later._id);
  if (!previous) return;
  const visit = await pastVisit(ctx, userId, chapter._id);
  if (visit) await ctx.db.delete(visit._id);
  await ctx.db.insert("comicReadingHistory", {
    userId, publicationId: previous.progress.publicationId, updatedAt: previous.updatedAt ?? previous._creationTime,
  });
}
