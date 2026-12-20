import { v } from "convex/values";
import { sha256, sign, type LinkOptions, type Metadata, type Operation, type Preview } from "../../storage/signature";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, internalQuery, type ActionCtx, type MutationCtx, type QueryCtx } from "../_generated/server";
import { fileId, metadata, type FileId } from "./model";
import { objectKey } from "./paths";

export function configured() {
  const { FILES_URL, FILES_SECRET } = process.env;
  if (!FILES_URL && !FILES_SECRET) return false;
  if (!FILES_URL?.startsWith("https://") || !FILES_SECRET) throw new Error("Configuration R2 incomplète.");
  return true;
}

export function link(key: string, method: Operation, upload?: Metadata, published = false, from?: string) {
  return workerLink(key, method, { upload, published, from });
}

export function workerLink(key: string, method: Operation, options: LinkOptions) {
  if (!configured()) throw new Error("Stockage R2 indisponible.");
  return sign(process.env.FILES_URL!, process.env.FILES_SECRET!, key, method, options);
}

// Les anciennes références sont conservées en base, sans accès au stockage Convex.
export function isR2File(ctx: QueryCtx, id?: FileId) {
  return !!id && !!ctx.db.normalizeId("r2Files", id);
}

export async function fileInfo(ctx: QueryCtx, id: FileId) {
  const object = ctx.db.normalizeId("r2Files", id);
  return object ? ctx.db.get(object) : null;
}

export async function fileUrl(ctx: QueryCtx, id: FileId, published = false, preview?: Preview) {
  const file = await fileInfo(ctx, id);
  if (!file || file.pending) return null;
  // Les liens émis pendant le classement restent valables une fois la copie terminée.
  return workerLink(file.destination ?? file.key, "GET", {
    published, preview, from: file.destination ? file.key : undefined,
  });
}

export const resolve = internalQuery({
  args: {
    id: fileId,
    preview: v.optional(v.object({
      size: v.number(),
      crop: v.optional(v.object({ x: v.number(), y: v.number(), width: v.number(), height: v.number() })),
    })),
  },
  handler: (ctx, { id, preview }) => fileUrl(ctx, id, false, preview),
});

export function resolveFile(ctx: ActionCtx, id: FileId, preview?: Preview): Promise<string | null> {
  return ctx.runQuery(internal.files.storage.resolve, { id, preview });
}

export async function readFile(ctx: ActionCtx, id: FileId) {
  const url = await resolveFile(ctx, id);
  if (!url) return null;
  const result = await fetch(url, { redirect: "error" });
  if (!result.ok) throw new Error("Lecture de l’objet R2 impossible.");
  return result.blob();
}

export const register = internalMutation({
  args: { key: v.string(), info: metadata },
  handler: (ctx, { key, info }) => ctx.db.insert("r2Files", { key, ...info }),
});

// Réservé aux rendus produits côté serveur et aux anciens clients.
export async function storeFile(ctx: ActionCtx, blob: Blob, folder: string): Promise<FileId> {
  const key = objectKey(folder);
  const info = { sha256: await sha256(blob), size: blob.size, contentType: blob.type };
  const response = await fetch(await link(key, "PUT", info), {
    method: "PUT", body: blob, headers: { "Content-Type": blob.type }, redirect: "error",
  });
  if (!response.ok) throw new Error("Envoi vers R2 impossible (" + response.status + ").");
  return ctx.runMutation(internal.files.storage.register, { key, info });
}

export const erase = internalAction({
  args: { key: v.string(), retry: v.optional(v.number()) },
  handler: async (ctx, { key, retry = 0 }) => {
    try {
      const result = await fetch(await link(key, "DELETE"), { method: "DELETE", redirect: "error" });
      if (!result.ok) throw new Error("Suppression R2 impossible.");
    } catch (error) {
      if (retry >= 5) throw error;
      await ctx.scheduler.runAfter(10_000 * 3 ** retry, internal.files.storage.erase, { key, retry: retry + 1 });
    }
  },
});

// Planifier la suppression seulement si la transaction qui détache le fichier aboutit.
export async function deleteFile(ctx: MutationCtx, id: FileId) {
  const object = ctx.db.normalizeId("r2Files", id);
  if (!object) return;
  const file = await ctx.db.get(object);
  if (!file) return;
  await ctx.db.delete(object);
  await ctx.scheduler.runAfter(0, internal.files.storage.erase, { key: file.key });
  if (file.destination) await ctx.scheduler.runAfter(0, internal.files.storage.erase, { key: file.destination });
}

export const remove = internalMutation({
  args: { ids: v.array(fileId) },
  handler: async (ctx, { ids }) => {
    for (const id of ids) await deleteFile(ctx, id);
  },
});

export async function discard(ctx: ActionCtx, ...ids: FileId[]) {
  if (!ids.length) return;
  await ctx.runMutation(internal.files.storage.remove, { ids });
}
