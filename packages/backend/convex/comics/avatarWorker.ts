"use node";

import { limitedBlob } from "../../storage/image";
import { discard, storeFile } from "../files/storage";
import { folders } from "../files/paths";
import { illustratedSeries } from "./seriesInfo";
import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import { action, internalAction } from "../_generated/server";
import sharp from "sharp";

const maxBytes = 5 * 1024 * 1024;

export async function avatarThumbnail(file: Blob) {
  const image = await sharp(await file.arrayBuffer(), { limitInputPixels: 32_000_000 })
    .autoOrient().resize(112, 112, { fit: "cover" }).webp({ quality: 80 }).toBuffer();
  return Uint8Array.from(image).buffer;
}

export async function avatarImage(url: string) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(10_000) });
  const type = response.headers.get("content-type")?.split(";")[0];
  if (!response.ok || !response.body || !type?.startsWith("image/")) {
    throw new Error("Photo de profil indisponible.");
  }
  const blob = await limitedBlob(response, maxBytes);
  if (!blob) throw new Error("La photo de profil dépasse 5 Mio.");
  return blob;
}

export const generate = internalAction({
  args: { creatorId: v.id("creators") },
  handler: async (ctx, { creatorId }): Promise<boolean> => {
    const avatars = internal.comics.avatars;
    const source = await ctx.runQuery(avatars.source, { creatorId });
    if (!source) return false;
    const bytes = await avatarThumbnail(await avatarImage(source.url));
    const file = await storeFile(ctx, new Blob([bytes], { type: "image/webp" }), folders.avatar(creatorId));
    const saved = await ctx.runMutation(avatars.save, { creatorId, image: source.image, file });
    if (!saved) await discard(ctx, file);
    return saved;
  },
});

export const saveSeriesCover = action({
  args: { ...illustratedSeries, image: v.bytes() },
  handler: async (ctx, { image, ...fields }): Promise<void> => {
    if (image.byteLength > 1024 * 1024) throw new ConvexError("Couverture trop volumineuse.");
    await ctx.runMutation(internal.comicSeries.checkCover, { seriesId: fields.seriesId });
    const jpeg = await sharp(image, { limitInputPixels: 8_000_000 })
      .autoOrient().resize(1200, 1680, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 91 }).toBuffer()
      .catch(() => { throw new ConvexError("Image de couverture illisible."); });
    const file = await storeFile(ctx, new Blob([Uint8Array.from(jpeg)], { type: "image/jpeg" }), folders.staging);
    try {
      await ctx.runMutation(internal.comicSeries.saveIllustrated, { ...fields, file });
    } catch (error) {
      await discard(ctx, file);
      throw error;
    }
  },
});
