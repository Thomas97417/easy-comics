import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { httpAction, internalMutation, internalQuery } from "../_generated/server";
import { authComponent } from "../auth";
import { headers, fail, json, limitFileRequest } from "../comics/httpFiles";
import { isUuid } from "./access";
import { scope } from "./tables";

export const store = internalMutation({
  args: { ...scope, storage: v.id("_storage") },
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
    await ctx.storage.delete(file.storage);
    await ctx.db.delete(id);
  },
});

export const lookup = internalQuery({
  args: { ...scope, fileId: v.string() },
  handler: async (ctx, { fileId, ownerId, draftKey }) => {
    const id = ctx.db.normalizeId("agentFiles", fileId);
    const file = id && (await ctx.db.get(id));
    return file && file.ownerId === ownerId && file.draftKey === draftKey ? file.storage : null;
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
    const blob = storage && (await ctx.storage.get(storage));
    if (!blob) return fail("Image introuvable.", 404);
    return new Response(blob, { headers: { ...headers(), "Content-Type": blob.type } });
  }
  const max = 1024 * 1024;
  if (Number(request.headers.get("content-length")) > max) return fail("Image trop volumineuse.", 413);
  const limited = await limitFileRequest(ctx, "agentUpload", ownerId);
  if (limited) return limited;
  const file = await request.blob();
  const bytes = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  if (
    file.type !== "image/jpeg" ||
    file.size > max ||
    bytes[0] !== 255 ||
    bytes[1] !== 216 ||
    bytes[2] !== 255
  ) {
    return fail("Envoyez une image JPEG de 1 Mio maximum.", 400);
  }
  const storage = await ctx.storage.store(file);
  try {
    const id = await ctx.runMutation(internal.agent.files.store, { ownerId, draftKey, storage });
    return json({ id });
  } catch {
    await ctx.storage.delete(storage);
    return fail("Impossible d’enregistrer l’image.", 500);
  }
});
