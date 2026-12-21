"use node";

import { discard, readFile, storeFile } from "../files/storage";
import { folders } from "../files/paths";
import { fileId } from "../files/model";
import { v } from "convex/values";
import sharp from "sharp";
import { internal } from "../_generated/api";
import { internalAction, type ActionCtx } from "../_generated/server";
import type { ThumbnailSize, ThumbnailTarget } from "./thumbnails";

const formats = {
  // Les cartes atteignent 340 px de large sur les écrans à double densité.
  card: { width: 720, height: 1440, quality: 86 },
  search: { width: 160, height: 224, quality: 80 },
  avatar: { width: 112, height: 112, quality: 80 },
};

export async function thumbnailBytes(file: Blob, kind: ThumbnailSize | "avatar") {
  // Garder le cadrage d’origine pour partager le fichier entre portrait et paysage.
  const { width, height, quality } = formats[kind];
  const input = sharp(await file.arrayBuffer(), { limitInputPixels: 32_000_000 }).autoOrient();
  const resized = kind === "avatar"
    ? input.resize(width, height, { fit: "cover" })
    : input.resize(width, height, { fit: "inside", withoutEnlargement: true });
  const image = await resized.webp({ quality }).toBuffer();
  return Uint8Array.from(image).buffer;
}

async function render(ctx: ActionCtx, { id, source, sizes = ["card", "search"] }: ThumbnailTarget & { sizes?: ThumbnailSize[] }) {
  const file = await readFile(ctx, source);
  if (!file) return false;
  let created = false;
  for (const size of sizes) {
    const bytes = await thumbnailBytes(file, size);
    const thumbnail = await storeFile(ctx, new Blob([bytes], { type: "image/webp" }), folders.catalog(id));
    const saved = await ctx.runMutation(internal.comics.thumbnails.save, { id, source, size, file: thumbnail });
    if (saved) created = true;
    else await discard(ctx, thumbnail);
  }
  return created;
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
