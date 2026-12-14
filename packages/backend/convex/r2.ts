import { R2 } from "@convex-dev/r2";
import { components } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import { isOwnedAvatar } from "./comics/avatarSync";
import { requireComicUser } from "./comics/shared";
import { rateLimiter } from "./rateLimits";

export const r2 = new R2(components.r2);

export const { syncMetadata, listMetadata, getMetadata } = r2.clientApi<DataModel>({
  onUpload: async (ctx) => {
    const user = await requireComicUser(ctx);
    await rateLimiter.limit(ctx, "r2Sync", { key: user._id, throws: true });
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
  args: {},
  handler: async (ctx) => {
    const user = await requireUploader(ctx);
    // Delete the old avatar from R2 if it exists
    if (user.image && isOwnedAvatar(user._id, user.image)) {
      await r2.deleteObject(ctx, user.image);
    }
    const key = `avatars/${user._id}/${crypto.randomUUID()}`;
    return r2.generateUploadUrl(key);
  },
});
