import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { r2 } from "../r2";
import { isOwnedAvatar, isProviderAvatar, syncAvatar } from "./avatarSync";

export async function creatorAvatar(ctx: QueryCtx, { userId, searchAvatar }: Doc<"creators">) {
  if (searchAvatar !== undefined) return searchAvatar ? ctx.storage.getUrl(searchAvatar) : null;
  // Pendant la génération et pour les anciens profils, conserver la photo d’origine.
  const image = (await authComponent.getAnyUserById(ctx, userId))?.image;
  if (!image) return null;
  if (/^https?:\/\//i.test(image)) return image;

  if (!isOwnedAvatar(userId, image)) return null;
  return (await r2.getMetadata(ctx, image))?.url ?? null;
}

export const source = internalQuery({
  args: { creatorId: v.id("creators") },
  handler: async (ctx, { creatorId }) => {
    const creator = await ctx.db.get(creatorId);
    if (!creator || creator.searchAvatar !== undefined) return null;
    const image = (await authComponent.getAnyUserById(ctx, creator.userId))?.image;
    if (!image) return null;
    if (isProviderAvatar(image)) return { image, url: image };
    if (!isOwnedAvatar(creator.userId, image)) return null;
    // L’envoi R2 est terminé, mais ses métadonnées peuvent encore être en cours de synchronisation.
    return { image, url: await r2.getUrl(image) };
  },
});

type Avatar = { creatorId: Id<"creators">; image: string; bytes: ArrayBuffer };

export async function saveAvatar(ctx: MutationCtx, { creatorId, image, bytes }: Avatar) {
  const creator = await ctx.db.get(creatorId);
  if (!creator || creator.searchAvatar !== undefined) return false;
  // Une photo plus récente a pu être choisie pendant le redimensionnement.
  const user = await authComponent.getAnyUserById(ctx, creator.userId);
  if (user?.image !== image) return false;
  const searchAvatar = await ctx.storage.store(new Blob([bytes], { type: "image/webp" }));
  await ctx.db.patch(creatorId, { searchAvatar });
  return true;
}

export const save = internalMutation({
  args: { creatorId: v.id("creators"), image: v.string(), bytes: v.bytes() },
  handler: saveAvatar,
});

export const backfill = internalMutation({
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, { cursor }) => {
    const batch = await ctx.db.query("creators").paginate({ cursor: cursor ?? null, numItems: 16 });
    let scheduled = 0;
    for (const creator of batch.page) {
      if (creator.searchAvatar !== undefined) continue;
      const user = await authComponent.getAnyUserById(ctx, creator.userId);
      if (await syncAvatar(ctx, creator, user?.image)) scheduled++;
    }
    if (!batch.isDone) {
      await ctx.scheduler.runAfter(1000, internal.comics.avatars.backfill, { cursor: batch.continueCursor });
    }
    return { scheduled, hasMore: !batch.isDone };
  },
});
