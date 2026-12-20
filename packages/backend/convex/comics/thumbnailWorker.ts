"use node";

import { discard, readFile, storeFile } from "../files/storage";
import { folders } from "../files/paths";
import { fileId } from "../files/model";
import { v } from "convex/values";
import sharp from "sharp";
import { internal } from "../_generated/api";
import { internalAction, type ActionCtx } from "../_generated/server";
import type { ThumbnailTarget } from "./thumbnails";

export async function thumbnailBytes(file: Blob, kind: "cover" | "avatar" = "cover") {
  // Garder le cadrage d’origine pour partager le fichier entre portrait et paysage.
  const input = sharp(await file.arrayBuffer(), { limitInputPixels: 32_000_000 }).autoOrient();
  const resized = kind === "avatar"
    ? input.resize(112, 112, { fit: "cover" })
    : input.resize(160, 224, { fit: "inside", withoutEnlargement: true });
  const image = await resized.webp({ quality: 80 }).toBuffer();
  return Uint8Array.from(image).buffer;
}

async function render(ctx: ActionCtx, target: ThumbnailTarget) {
  const file = await readFile(ctx, target.source);
  if (!file) return false;
  const thumbnail = await storeFile(ctx, new Blob([await thumbnailBytes(file)], { type: "image/webp" }), folders.catalog(target.id));
  const saved = await ctx.runMutation(internal.comics.thumbnails.save, { ...target, file: thumbnail });
  if (!saved) await discard(ctx, thumbnail);
  return saved;
}

export const generate = internalAction({
  args: { id: v.union(v.id("series"), v.id("publications")), source: fileId },
  handler: (ctx, target): Promise<boolean> => render(ctx, target),
});

type BatchResult = { created: number; failed: number; hasMore: boolean };

export const backfill = internalAction({
  args: {
    table: v.optional(v.union(v.literal("publications"), v.literal("series"))),
    cursor: v.optional(v.string()),
  },
  handler: async (ctx, { table = "publications", cursor }): Promise<BatchResult> => {
    const batch = await ctx.runQuery(internal.comics.thumbnails.missing, { table, cursor: cursor ?? null });
    let created = 0;
    let failed = 0;
    for (const target of batch.targets) {
      try {
        if (await render(ctx, target)) created++;
      } catch (error) {
        failed++;
        console.error("Échec de la miniature", target.id, error);
      }
    }
    // Les chapitres alimentent aussi leur série quand ils partagent une couverture.
    if (batch.cursor) {
      await ctx.scheduler.runAfter(0, internal.comics.thumbnailWorker.backfill, { table, cursor: batch.cursor });
    } else if (table === "publications") {
      await ctx.scheduler.runAfter(0, internal.comics.thumbnailWorker.backfill, { table: "series" });
    }
    return { created, failed, hasMore: !!batch.cursor || table === "publications" };
  },
});
