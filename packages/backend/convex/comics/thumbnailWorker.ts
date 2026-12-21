import { v } from "convex/values";
import { z } from "zod";
import { maxPublicationPageSize } from "../../comic-file";
import { internal } from "../_generated/api";
import { internalAction, type ActionCtx } from "../_generated/server";
import { fileId } from "../files/model";
import { folders, objectKey } from "../files/paths";
import { workerLink } from "../files/storage";
import type { ThumbnailTarget } from "./thumbnails";

const webp = z.object({
  contentType: z.literal("image/webp"),
  size: z.number().int().positive().max(maxPublicationPageSize),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
});

async function render(ctx: ActionCtx, { id, source }: ThumbnailTarget): Promise<boolean> {
  const thumbnails = internal.comics.thumbnails;
  const job = await ctx.runQuery(thumbnails.prepare, { id, source });
  if (!job) return false;
  const outputs = job.sizes.map(size => ({ size, key: objectKey(folders.catalog(id)) }));
  const catalog = Object.fromEntries(outputs.map(({ size, key }) => [size, key]));
  const url = await workerLink(job.key, "POST", { from: job.from, catalog });
  try {
    const response = await fetch(url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(30_000) });
    if (response.status !== 201) throw new Error(`Génération Cloudflare impossible (${response.status}).`);
    const result = await response.json();
    const images = outputs.map(({ key, size }) => ({ key, size, info: webp.parse(result[size]) }));
    return await ctx.runMutation(thumbnails.save, { id, source, images });
  } catch (error) {
    // Une coupure peut survenir après la création d’un seul des deux objets.
    for (const { key } of outputs) await ctx.scheduler.runAfter(60_000, internal.files.storage.erase, { key });
    throw error;
  }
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
