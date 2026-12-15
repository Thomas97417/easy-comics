import { defineTable } from "convex/server";
import { v } from "convex/values";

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
  comicReadingPreferences: defineTable({
    userId: v.string(),
    mode: readingMode,
  }).index("by_user", ["userId"]),
  comicReadingProgress: defineTable({
    userId: v.string(),
    targetId: readingTarget,
    progress: readingProgress,
  }).index("by_user_and_target", ["userId", "targetId"]),
};
