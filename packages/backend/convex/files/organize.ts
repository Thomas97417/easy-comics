import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type MutationCtx } from "../_generated/server";
import type { FileId } from "./model";
import { folders } from "./paths";
import { fileInfo, link } from "./storage";

// À la première sauvegarde, l’ID du projet ou du chapitre n’existe pas encore.
// La réservation et l’écriture métier sont terminées avant de déplacer le flux.
export async function organize(ctx: MutationCtx, id: FileId, folder: string) {
  const file = await fileInfo(ctx, id);
  if (!file || file.pending || file.destination || !file.key.startsWith("staging/")) return;
  const destination = folder + "/" + file.key.slice("staging/".length);
  await ctx.db.patch(file._id, { destination });
  await ctx.scheduler.runAfter(0, internal.files.organize.move, { id: file._id });
}

export async function organizePages(ctx: MutationCtx, publicationId: Id<"publications">,
  { pages, cover }: { pages: FileId[]; cover?: FileId }) {
  const ids = new Set(pages);
  if (cover) ids.add(cover);
  await Promise.all([...ids].map(id => organize(ctx, id, folders.publication(publicationId))));
}

const ref = { id: v.id("r2Files") };

export const pending = internalQuery({
  args: ref,
  handler: async (ctx, { id }) => {
    const file = await ctx.db.get(id);
    if (!file?.destination || file.pending) return null;
    const { destination, key, size, contentType, sha256 } = file;
    const url = await link(destination, "POST", { size, contentType, sha256 }, false, key);
    return { key, destination, url };
  },
});

export const finish = internalMutation({
  args: { ...ref, key: v.string(), destination: v.string() },
  handler: async (ctx, { id, key, destination }) => {
    const file = await ctx.db.get(id);
    if (!file) {
      // La copie a pu se terminer après une suppression concurrente.
      await ctx.scheduler.runAfter(0, internal.files.storage.erase, { key: destination });
      return;
    }
    if (file.key !== key || file.destination !== destination) return;
    await ctx.db.patch(id, { key: destination, destination: undefined });
    // Empêcher de recréer la source avec une URL d’envoi encore valide.
    const wait = Math.max(0, file._creationTime + 16 * 60_000 - Date.now());
    await ctx.scheduler.runAfter(wait, internal.files.storage.erase, { key });
  },
});

export const move = internalAction({
  args: { ...ref, retry: v.optional(v.number()) },
  handler: async (ctx, { id, retry = 0 }): Promise<void> => {
    try {
      const job = await ctx.runQuery(internal.files.organize.pending, { id });
      if (!job) return;
      const result = await fetch(job.url, { method: "POST", redirect: "error" });
      if (result.status !== 204) throw new Error("Classement R2 impossible (" + result.status + ").");
      await ctx.runMutation(internal.files.organize.finish, { id, key: job.key, destination: job.destination });
    } catch (error) {
      if (retry >= 5) throw error;
      await ctx.scheduler.runAfter(10_000 * 3 ** retry, internal.files.organize.move, { id, retry: retry + 1 });
    }
  },
});
