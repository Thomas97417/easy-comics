import { ConvexError, v } from "convex/values";
import { metadata } from "./files/model";
import { configured, link } from "./files/storage";
import { R2 } from "@convex-dev/r2";
import { components } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { isOwnedAvatar, isWorkerAvatar } from "./comics/avatarSync";
import { requireComicUser } from "./comics/shared";
import { rateLimiter } from "./rateLimits";

export const r2 = new R2(components.r2);

export const { syncMetadata } = r2.clientApi<DataModel>({
  onUpload: async (ctx) => {
    const user = await requireComicUser(ctx);
    await rateLimiter.limit(ctx, "r2Sync", { key: user._id, throws: true });
  },
});

export const getMetadata = query({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    if (isWorkerAvatar(key)) return { url: await link(key, "GET", undefined, true) };
    if (!key.startsWith("avatars/") || !r2.config.bucket) return null;
    return r2.getMetadata(ctx, key);
  },
});

async function requireUploader(ctx: MutationCtx) {
  const user = await requireComicUser(ctx);
  await rateLimiter.limit(ctx, "r2Upload", { key: user._id, throws: true });
  return user;
}

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUploader(ctx);
    return r2.generateUploadUrl();
  },
});

export const generateUserUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUploader(ctx);
    const key = `uploads/${crypto.randomUUID()}`;
    return r2.generateUploadUrl(key);
  },
});

export const generateAvatarUploadUrl = mutation({
  args: { info: v.optional(metadata) },
  handler: async (ctx, { info }) => {
    const user = await requireUploader(ctx);
    if (configured()) {
      if (!info || !Number.isSafeInteger(info.size) || info.size < 1 || info.size > 5 * 1024 * 1024 ||
        !/^image\/(jpeg|png|webp|gif|avif)$/.test(info.contentType) || !/^[0-9a-f]{64}$/.test(info.sha256)) {
        throw new ConvexError("Choisissez une image JPEG, PNG, WebP, GIF ou AVIF de 5 Mio maximum.");
      }
      const key = `avatars/${user._id}/r2-${crypto.randomUUID()}`;
      return { key, url: await link(key, "PUT", info), direct: true };
    }
    // Delete the old avatar from R2 if it exists
    if (user.image && isOwnedAvatar(user._id, user.image)) {
      await r2.deleteObject(ctx, user.image);
    }
    const key = `avatars/${user._id}/${crypto.randomUUID()}`;
    return r2.generateUploadUrl(key);
  },
});
