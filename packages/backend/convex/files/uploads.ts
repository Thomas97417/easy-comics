import { v } from "convex/values";
import { z } from "zod";
import {
  comicFileType, maxComicFileSize, maxManifestSize, maxPublicationPageSize, maxThumbnailSize, readManifestSize,
} from "../../comic-file";
import { limitedBlob } from "../../storage/image";
import type { Metadata } from "../../storage/signature";
import { internal } from "../_generated/api";
import { httpAction, internalMutation, type ActionCtx, type MutationCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { fail, json, limitFileRequest } from "./http";
import { fileId, metadata, purpose, type FileId, type Purpose } from "./model";
import { configured, deleteFile, discard, link, workerLink } from "./storage";
import { findProjectByDraft } from "../comics/shared";
import { folders, objectKey } from "./paths";

const uploadRequest = z.object({
  purpose: z.enum(["draft", "agent", "publication", "thumbnail"]),
  draftKey: z.guid().optional(),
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
  const draftKey = purpose === "draft" || purpose === "publication" ? parsed.data.draftKey : undefined;
  const limited = await limitFileRequest(ctx, limits[purpose], user._id);
  if (limited) return limited;
  const type = purpose === "draft" ? comicFileType : "image/jpeg";
  const max = {
    agent: 1024 * 1024, draft: maxComicFileSize, publication: maxPublicationPageSize, thumbnail: maxThumbnailSize,
  }[purpose];
  if ((purpose !== "publication" && files.length !== 1) || files.some(f => f.contentType !== type || f.size > max) ||
    files.reduce((total, f) => total + f.size, 0) > maxComicFileSize) return fail("Format ou taille invalide.", 400);
  const uploads = await ctx.runMutation(internal.files.uploads.stage, { ownerId: user._id, purpose, files, draftKey });
  return json({ uploads });
});

async function uploadFolder(ctx: MutationCtx, ownerId: string, purpose: Purpose, draftKey?: string) {
  if (purpose === "thumbnail") return folders.projectThumbnail;
  if (purpose === "agent") return folders.agent(ownerId);
  const project = draftKey && await findProjectByDraft(ctx, ownerId, draftKey);
  if (project && purpose === "draft") return folders.project(ownerId, project._id);
  if (project && purpose === "publication" && project.publicationId) return folders.publication(project.publicationId);
  return folders.staging;
}

export async function reserve(ctx: MutationCtx, ownerId: string, purpose: Purpose, files: Metadata[], draftKey?: string) {
  const folder = await uploadFolder(ctx, ownerId, purpose, draftKey);
  const uploads = await Promise.all(files.map(async info => {
    const key = objectKey(folder);
    const id = await ctx.db.insert("r2Files", { ...info, key, pending: { ownerId, purpose, draftKey } });
    return { id, url: await link(key, "PUT", info) };
  }));
  await ctx.scheduler.runAfter(3600_000, internal.files.uploads.expire, { ids: uploads.map(u => u.id) });
  return uploads;
}

export const stage = internalMutation({
  args: { ownerId: v.string(), purpose, files: v.array(metadata), draftKey: v.optional(v.string()) },
  handler: (ctx, args) => reserve(ctx, args.ownerId, args.purpose, args.files, args.draftKey),
});

export const expire = internalMutation({
  args: { ids: v.array(fileId) },
  handler: async (ctx, { ids }) => {
    for (const id of ids) if ((await ctx.db.get(id))?.pending) await deleteFile(ctx, id);
  },
});

// Une réservation ne peut être consommée qu’une fois et pour le compte qui l’a créée.
export const consume = internalMutation({
  args: { ownerId: v.string(), purpose, ids: v.array(v.string()), draftKey: v.optional(v.string()) },
  handler: async (ctx, { ownerId, purpose, ids, draftKey }) => {
    const result = [];
    for (const raw of ids) {
      const id = ctx.db.normalizeId("r2Files", raw);
      const file = id && await ctx.db.get(id);
      if (!file || file.pending?.ownerId !== ownerId || file.pending.purpose !== purpose ||
        (file.pending.draftKey !== undefined && file.pending.draftKey !== draftKey)) {
        throw new Error("Envoi introuvable ou déjà utilisé.");
      }
      await ctx.db.patch(file._id, { pending: undefined });
      result.push({ id: file._id, key: file.key, size: file.size, sha256: file.sha256, contentType: file.contentType });
    }
    return result;
  },
});

type Upload = Metadata & { key: string };

// R2 vérifie l’empreinte sur le corps entier, même pour une lecture partielle.
async function readPrefix({ key, contentType, sha256, size }: Upload, prefix?: number) {
  const method = prefix === undefined ? "HEAD" : "GET";
  const url = await workerLink(key, method, { prefix });
  const response = await fetch(url, { method, redirect: "error" });
  if (!response.ok || Number(response.headers.get("X-File-Size")) !== size ||
    response.headers.get("Content-Type") !== contentType || response.headers.get("X-File-Sha256") !== sha256) {
    await response.body?.cancel();
    throw new Error("Fichier R2 invalide.");
  }
  if (prefix === undefined) return new Blob();
  const blob = await limitedBlob(response, prefix);
  if (blob?.size !== prefix) throw new Error("Envoi incomplet.");
  return blob;
}

export async function validateUpload(file: Upload, purpose: Purpose, manifestSize?: number) {
  if (purpose === "import") return readPrefix(file);
  if (purpose !== "draft") return readPrefix(file, Math.min(file.size, 3));
  if (file.size < 5) throw new Error("Archive incomplète.");
  // Les clients sans indication de taille nécessitent une première lecture de quatre octets.
  // La route vérifie ensuite le manifeste reçu et sa longueur d’après l’en-tête réel.
  const length = manifestSize ?? await readManifestSize(await readPrefix(file, 4));
  if (!Number.isSafeInteger(length) || length < 1 || length > maxManifestSize || length + 4 > file.size) {
    throw new Error("Taille de manifeste invalide.");
  }
  return readPrefix(file, length + 4);
}

export async function receive(
  ctx: ActionCtx, ownerId: string, purpose: Purpose, ids: string[], draftKey?: string, manifestSize?: number,
) {
  const objects: (Upload & { id: FileId })[] =
    await ctx.runMutation(internal.files.uploads.consume, { ownerId, purpose, ids, draftKey });
  try {
    if (objects.reduce((n, file) => n + file.size, 0) > maxComicFileSize && purpose !== "import") {
      throw new Error("Envoi trop volumineux.");
    }
    const result = [];
    for (let i = 0; i < objects.length; i += 6) {
      const batch = await Promise.all(objects.slice(i, i + 6).map(async file => ({
        id: file.id, size: file.size, blob: await validateUpload(file, purpose, manifestSize),
      })));
      result.push(...batch);
    }
    return result;
  } catch (error) {
    await discard(ctx, ...objects.map(o => o.id));
    throw error;
  }
}
