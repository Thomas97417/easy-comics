import { fileId } from "../files/model";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { httpAction, internalMutation, internalQuery, type QueryCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { download, fail, json, limitFileRequest } from "../files/http";
import { deleteFile, discard, storedUrl, storeFile } from "../files/storage";
import { receive } from "../files/uploads";
import { folders } from "../files/paths";
import { isUuid } from "./access";
import { scope } from "./tables";

export const store = internalMutation({
  args: { ...scope, storage: fileId },
  handler: async (ctx, args): Promise<Id<"agentFiles">> => {
    const id = await ctx.db.insert("agentFiles", { ...args, pending: true });
    await ctx.scheduler.runAfter(3600_000, internal.agent.files.expire, { id });
    return id;
  },
});

// Uploads and their message or card are separate transactions.
export const expire = internalMutation({
  args: { id: v.id("agentFiles") },
  handler: async (ctx, { id }) => {
    const file = await ctx.db.get(id);
    if (!file?.pending) return;
    await deleteFile(ctx, file.storage);
    await ctx.db.delete(id);
  },
});

const fileLookup = { ...scope, fileId: v.string() };

async function ownedFile(ctx: QueryCtx, { fileId, ownerId, draftKey }: { fileId: string; ownerId: string; draftKey: string }) {
  const id = ctx.db.normalizeId("agentFiles", fileId);
  const file = id && (await ctx.db.get(id));
  return file && file.ownerId === ownerId && file.draftKey === draftKey ? file.storage : null;
}

export const lookup = internalQuery({ args: fileLookup, handler: ownedFile });

// Une seule requête vérifie le compte et le brouillon puis signe la référence.
export const reference = internalQuery({
  args: { ...fileLookup, size: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const storage = await ownedFile(ctx, args);
    if (!storage) return null;
    const file = await ctx.db.get(storage);
    if (!file || file.pending) return null;
    const url = await storedUrl(file, false, args.size ? { size: args.size } : undefined);
    return url && { storage, url, mimeType: args.size ? "image/jpeg" : file.contentType };
  },
});

export const serve = httpAction(async (ctx, request) => {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user) return fail("Connectez-vous pour continuer.", 401);
  const params = new URL(request.url).searchParams;
  const draftKey = params.get("draftKey") ?? "";
  if (!isUuid(draftKey)) return fail("Brouillon invalide.", 400);
  const ownerId = user._id;
  if (request.method === "GET") {
    const limited = await limitFileRequest(ctx, "agentDownload", ownerId);
    if (limited) return limited;
    const storage = await ctx.runQuery(internal.agent.files.lookup, {
      ownerId,
      draftKey,
      fileId: params.get("fileId") ?? "",
    });
    return storage ? download(ctx, storage) : fail("Image introuvable.", 404);
  }
  const max = 1024 * 1024;
  if (Number(request.headers.get("content-length")) > max) return fail("Image trop volumineuse.", 413);
  const limited = await limitFileRequest(ctx, "agentUpload", ownerId);
  if (limited) return limited;
  const upload = params.get("upload");
  const staged = upload ? await receive(ctx, ownerId, "agent", [upload]).catch(() => null) : null;
  if (upload && !staged) return fail("Envoi R2 invalide.", 400);
  const file = staged?.[0].blob ?? await request.blob();
  const bytes = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  if (
    file.type !== "image/jpeg" ||
    file.size > max ||
    bytes[0] !== 255 ||
    bytes[1] !== 216 ||
    bytes[2] !== 255
  ) {
    if (staged) await discard(ctx, staged[0].id);
    return fail("Envoyez une image JPEG de 1 Mio maximum.", 400);
  }
  const storage = staged?.[0].id ?? await storeFile(ctx, file, folders.agent(ownerId));
  try {
    const id = await ctx.runMutation(internal.agent.files.store, { ownerId, draftKey, storage });
    return json({ id });
  } catch {
    await discard(ctx, storage);
    return fail("Impossible d’enregistrer l’image.", 500);
  }
});
