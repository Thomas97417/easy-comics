import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { removeAvatar, syncAvatar } from "./avatarSync";

export function authorName(name: string) {
  return name.trim().slice(0, 120) || "Membre Trame";
}

export function normalizeSearchText(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/œ/g, "oe").replace(/æ/g, "ae")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function creatorByUser(ctx: QueryCtx, userId: string) {
  return ctx.db.query("creators").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
}

export function creatorNameFields(userName: string) {
  const name = authorName(userName);
  return { name, searchText: normalizeSearchText(name) };
}

export async function syncCreatorName(ctx: MutationCtx, creator: Doc<"creators">, userName: string) {
  const fields = creatorNameFields(userName);
  if (creator.name !== fields.name || creator.searchText !== fields.searchText) {
    await ctx.db.patch(creator._id, fields);
  }
}

type UserProfile = { _id: string; name: string; image?: string | null };

export async function syncCreatorProfile(ctx: MutationCtx, user: UserProfile, previous: UserProfile) {
  if (user.name === previous.name && user.image === previous.image) return;
  if (user.image !== previous.image) await removeAvatar(ctx, user._id, previous.image);
  const creator = await creatorByUser(ctx, user._id);
  if (!creator) return;
  if (user.name !== previous.name) await syncCreatorName(ctx, creator, user.name);
  if (user.image !== previous.image) await syncAvatar(ctx, creator, user.image);
}
