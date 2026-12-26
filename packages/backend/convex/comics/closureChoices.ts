import { v } from "convex/values";
import type { MutationCtx } from "../_generated/server";
import { internal } from "../_generated/api";

export const closureFields = { userId: v.string(), projects: v.boolean(), publications: v.boolean(), comments: v.boolean() };
export type Choices = { userId: string; projects: boolean; publications: boolean; comments: boolean };

function preference(ctx: MutationCtx, userId: string) {
  return ctx.db.query("closureChoices").withIndex("by_user", q => q.eq("userId", userId)).unique();
}

// Le choix est lié à la demande Better Auth. Aucun retrait avant la suppression effective du compte.
export async function prepareClosure(ctx: MutationCtx, choices: Choices) {
  const previous = await preference(ctx, choices.userId);
  const row = { ...choices, expires: Date.now() + 60_000 };
  if (previous) await ctx.db.replace(previous._id, row);
  else await ctx.db.insert("closureChoices", row);
}

export async function scheduleClosure(ctx: MutationCtx, userId: string) {
  const row = await preference(ctx, userId);
  if (row) await ctx.db.delete(row._id);
  const valid = row && row.expires >= Date.now() ? row : null;
  await ctx.scheduler.runAfter(0, internal.comics.publishing.removeUser, {
    ownerId: userId, keepSeries: !valid?.publications,
  });
  await ctx.scheduler.runAfter(0, internal.comicCreations.closeAccount, {
    userId, projects: !!valid?.projects, publications: !!valid?.publications, comments: !!valid?.comments,
  });
}
