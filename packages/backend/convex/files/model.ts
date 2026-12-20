import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";

// Les anciens identifiants restent valides jusqu’à la migration des archives.
export const fileId = v.union(v.id("_storage"), v.id("r2Files"));
export type FileId = Infer<typeof fileId>;
export const metadata = v.object({ size: v.number(), contentType: v.string(), sha256: v.string() });
export const purpose = v.union(v.literal("draft"), v.literal("publication"), v.literal("agent"), v.literal("thumbnail"), v.literal("import"));
export type Purpose = Infer<typeof purpose>;
export const r2Files = defineTable({
  ...metadata.fields,
  key: v.string(),
  destination: v.optional(v.string()),
  pending: v.optional(v.object({ ownerId: v.string(), purpose, draftKey: v.optional(v.string()) })),
});
