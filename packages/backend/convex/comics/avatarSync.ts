import { deleteFile } from "../files/storage";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export function isWorkerAvatar(key: string) {
  return /^avatars\/[a-zA-Z0-9_-]+\/r2-[a-f0-9-]{36}$/.test(key);
}

export async function removeAvatar(ctx: MutationCtx, userId: string, key?: string | null) {
  if (key && isOwnedAvatar(userId, key) && isWorkerAvatar(key)) {
    await ctx.scheduler.runAfter(0, internal.files.storage.erase, { key });
  }
}

export function isOwnedAvatar(userId: string, image: string) {
  const prefix = `avatars/${userId}/`;
  return image.startsWith(prefix) && /^[\w-]+$/.test(image.slice(prefix.length));
}

// Le champ image du compte peut être modifié directement par l’utilisateur.
export function isProviderAvatar(image: string) {
  try {
    const url = new URL(image);
    return url.protocol === "https:" && !url.port && !url.username && !url.password &&
      (url.hostname === "avatars.githubusercontent.com" || /^lh\d+\.googleusercontent\.com$/.test(url.hostname));
  } catch {
    return false;
  }
}

export async function syncAvatar(
  ctx: MutationCtx, creator: Pick<Doc<"creators">, "_id" | "userId" | "searchAvatar">, image?: string | null,
) {
  if (creator.searchAvatar) await deleteFile(ctx, creator.searchAvatar);
  const owned = image && isOwnedAvatar(creator.userId, image);
  const hasImage = image && (owned || /^https?:\/\//i.test(image));
  await ctx.db.patch(creator._id, { searchAvatar: hasImage ? undefined : null });
  if (!image || (!owned && !isProviderAvatar(image))) return false;
  await ctx.scheduler.runAfter(0, internal.comics.avatarWorker.generate, { creatorId: creator._id });
  return true;
}
