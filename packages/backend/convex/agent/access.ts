import { ConvexError } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { requireComicUser } from "../comics/shared";
import { defaultOptions } from "../../agent/commands";

export async function identity(ctx: QueryCtx, draftKey: string) {
  const user = await requireComicUser(ctx);
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(draftKey))
    throw new ConvexError("Brouillon invalide.");
  return { ownerId: user._id as string, draftKey };
}

type Scope = { ownerId: string; draftKey: string };
export function keyFor(ctx: QueryCtx, ownerId: string) {
  return ctx.db
    .query("agentKeys")
    .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
    .unique();
}
export function findThread(ctx: QueryCtx, { ownerId, draftKey }: Scope) {
  return ctx.db
    .query("agentThreads")
    .withIndex("by_draft", (q) => q.eq("ownerId", ownerId).eq("draftKey", draftKey))
    .unique();
}
export function cardsFor(ctx: QueryCtx, { ownerId, draftKey }: Scope) {
  return ctx.db
    .query("agentCards")
    .withIndex("by_draft", (q) => q.eq("ownerId", ownerId).eq("draftKey", draftKey))
    .collect();
}
export function historyFor(ctx: QueryCtx, { ownerId, draftKey }: Scope) {
  return ctx.db
    .query("agentTurns")
    .withIndex("by_draft", (q) => q.eq("ownerId", ownerId).eq("draftKey", draftKey))
    .order("desc");
}
export async function threadFor(ctx: MutationCtx, scope: Scope) {
  const thread = await findThread(ctx, scope);
  if (thread) return thread;
  const id = await ctx.db.insert("agentThreads", { ...scope, settings: defaultOptions });
  return (await ctx.db.get(id))!;
}
export async function owned(ctx: MutationCtx, scope: Scope, id: Id<"agentFiles"> | Id<"agentCards">) {
  const data = await ctx.db.get(id);
  if (!data || data.ownerId !== scope.ownerId || data.draftKey !== scope.draftKey) {
    throw new ConvexError("Référence introuvable.");
  }
  if ("pending" in data && data.pending) await ctx.db.patch(data._id, { pending: undefined });
}
export async function activeFor(ctx: MutationCtx, id: Id<"agentTurns">) {
  const user = await requireComicUser(ctx);
  const turn = await ctx.db.get(id);
  if (!turn || turn.ownerId !== user._id) throw new ConvexError("Demande introuvable.");
  const thread = await findThread(ctx, turn);
  if (!thread || thread.active !== id) throw new ConvexError("Cette demande est terminée.");
  return { thread, turn };
}
