"use node";

import { discard, storeFile } from "../files/storage";
import { folders } from "../files/paths";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction } from "../_generated/server";
import { thumbnailBytes } from "./thumbnailWorker";

const maxBytes = 5 * 1024 * 1024;

export async function avatarImage(url: string) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(10_000) });
  const type = response.headers.get("content-type")?.split(";")[0];
  if (!response.ok || !response.body || !type?.startsWith("image/")) {
    throw new Error("Photo de profil indisponible.");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("La photo de profil dépasse 5 Mio.");
    }
    chunks.push(value);
  }
  return new Blob(chunks, { type });
}

export const generate = internalAction({
  args: { creatorId: v.id("creators") },
  handler: async (ctx, { creatorId }): Promise<boolean> => {
    const avatars = internal.comics.avatars;
    const source = await ctx.runQuery(avatars.source, { creatorId });
    if (!source) return false;
    const bytes = await thumbnailBytes(await avatarImage(source.url), "avatar");
    const file = await storeFile(ctx, new Blob([bytes], { type: "image/webp" }), folders.avatar(creatorId));
    const saved = await ctx.runMutation(avatars.save, { creatorId, image: source.image, file });
    if (!saved) await discard(ctx, file);
    return saved;
  },
});
