import { v } from "convex/values";
import { z } from "zod";
import { comicFileType, maxComicFileSize, maxManifestSize, maxPublicationPageSize, maxThumbnailSize } from "../../comic-file";
import { sign, type Metadata } from "../../storage/signature";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { httpAction, internalMutation, type ActionCtx, type MutationCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { fail, json, limitFileRequest } from "./http";
import { metadata, purpose, type Purpose } from "./model";
import { configured, deleteFile, discard, link } from "./storage";

const uploadRequest = z.object({
  purpose: z.enum(["draft", "agent", "publication", "thumbnail"]),
  files: z.array(z.object({
    size: z.number().int().positive().max(maxComicFileSize),
    contentType: z.enum(["image/jpeg", comicFileType]),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
  })).min(1).max(301),
});

const limits = { draft: "stageDraft", agent: "stageAgent", thumbnail: "stageThumbnail", publication: "stagePublication" } as const;

export const prepare = httpAction(async (ctx, request) => {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user) return fail("Connectez-vous pour continuer.", 401);
  if (!configured()) return fail("Stockage R2 indisponible.", 503);
  if (Number(request.headers.get("content-length")) > 64 * 1024) return fail("Requête trop grande.", 413);
  const parsed = uploadRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Description de fichier invalide.", 400);
  const { files, purpose } = parsed.data;
  const limited = await limitFileRequest(ctx, limits[purpose], user._id);
  if (limited) return limited;
  const type = purpose === "draft" ? comicFileType : "image/jpeg";
  const max = {
    agent: 1024 * 1024, draft: maxComicFileSize, publication: maxPublicationPageSize, thumbnail: maxThumbnailSize,
  }[purpose];
  if ((purpose !== "publication" && files.length !== 1) || files.some(f => f.contentType !== type || f.size > max) ||
    files.reduce((total, f) => total + f.size, 0) > maxComicFileSize) return fail("Format ou taille invalide.", 400);
  const uploads = await ctx.runMutation(internal.files.uploads.stage, { ownerId: user._id, purpose, files });
  return json({ uploads });
});

export async function reserve(ctx: MutationCtx, ownerId: string, purpose: Purpose, files: Metadata[]) {
  const uploads = await Promise.all(files.map(async info => {
    const key = "files/" + crypto.randomUUID();
    const id = await ctx.db.insert("r2Files", { ...info, key, pending: { ownerId, purpose } });
    return { id, url: await link(key, "PUT", info) };
  }));
  await ctx.scheduler.runAfter(3600_000, internal.files.uploads.expire, { ids: uploads.map(u => u.id) });
  return uploads;
}

export const stage = internalMutation({
  args: { ownerId: v.string(), purpose, files: v.array(metadata) },
  handler: (ctx, args) => reserve(ctx, args.ownerId, args.purpose, args.files),
});

export const expire = internalMutation({
  args: { ids: v.array(v.id("r2Files")) },
  handler: async (ctx, { ids }) => {
    for (const id of ids) if ((await ctx.db.get(id))?.pending) await deleteFile(ctx, id);
  },
});

// Une réservation ne peut être consommée qu’une fois et pour le compte qui l’a créée.
export const consume = internalMutation({
  args: { ownerId: v.string(), purpose, ids: v.array(v.string()) },
  handler: async (ctx, { ownerId, purpose, ids }) => {
    const result = [];
    for (const raw of ids) {
      const id = ctx.db.normalizeId("r2Files", raw);
      const file = id && await ctx.db.get(id);
      if (!file || file.pending?.ownerId !== ownerId || file.pending.purpose !== purpose) {
        throw new Error("Envoi introuvable ou déjà utilisé.");
      }
      await ctx.db.patch(file._id, { pending: undefined });
      result.push({ id: file._id, key: file.key, size: file.size, sha256: file.sha256, contentType: file.contentType });
    }
    return result;
  },
});

export async function receive(ctx: ActionCtx, ownerId: string, purpose: Purpose, ids: string[]) {
  const objects: (Metadata & { key: string; id: Id<"r2Files"> })[] =
    await ctx.runMutation(internal.files.uploads.consume, { ownerId, purpose, ids });
  try {
    if (objects.reduce((n, file) => n + file.size, 0) > maxComicFileSize && purpose !== "import") {
      throw new Error("Envoi trop volumineux.");
    }
    // R2 a contrôlé l’empreinte sur le corps entier. Pour la validation métier,
    // seuls le manifeste de l’archive ou les trois octets de signature JPEG sont utiles.
    const result = [];
    for (let i = 0; i < objects.length; i += 6) {
      const batch = await Promise.all(objects.slice(i, i + 6).map(async ({ id, key, contentType, sha256, size }) => {
        const method = purpose === "import" ? "HEAD" : "GET";
        const prefix = purpose === "import" ? undefined : Math.min(size, purpose === "draft" ? maxManifestSize + 4 : 3);
        const url = await sign(process.env.FILES_URL!, process.env.FILES_SECRET!, key, method, { prefix });
        const r = await fetch(url, { method, redirect: "error" });
        if (!r.ok || Number(r.headers.get("X-File-Size")) !== size ||
          r.headers.get("Content-Type") !== contentType || r.headers.get("X-File-Sha256") !== sha256) {
          throw new Error("Fichier R2 invalide.");
        }
        const blob = await r.blob();
        if (prefix && blob.size !== prefix) throw new Error("Envoi incomplet.");
        return { id, blob, size };
      }));
      result.push(...batch);
    }
    return result;
  } catch (error) {
    await discard(ctx, ...objects.map(o => o.id));
    throw error;
  }
}
