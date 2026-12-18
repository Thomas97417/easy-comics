import { ConvexError } from "convex/values";
import { api } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { ActionCtx, MutationCtx, QueryCtx } from "../_generated/server";
import { checkModelSelection } from "../billing/quota";
import { requireComicUser } from "../comics/shared";
import { optionsSchema } from "../../agent/models";
import { initialOptions } from "./credentials";

export const isUuid = (value: string) => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);

export async function identity(ctx: QueryCtx, draftKey: string) {
  const user = await requireComicUser(ctx);
  if (!isUuid(draftKey)) throw new ConvexError("Brouillon invalide.");
  return { ownerId: user._id as string, draftKey };
}

export async function authenticatedOwner(ctx: ActionCtx): Promise<string> {
  const user = await ctx.runQuery(api.auth.getCurrentUser, {});
  if (!user) throw new ConvexError("Connectez-vous pour continuer.");
  return user._id;
}

type Scope = { ownerId: string; draftKey: string };
// The main conversation uses the missing key so existing threads and turns keep their history.
type ConversationScope = Scope & { conversationKey?: string };
export function threadsFor(ctx: QueryCtx, { ownerId, draftKey }: Scope) {
  return ctx.db
    .query("agentThreads")
    .withIndex("by_draft", (q) => q.eq("ownerId", ownerId).eq("draftKey", draftKey));
}
export function findThread(ctx: QueryCtx, { ownerId, draftKey, conversationKey }: ConversationScope) {
  return ctx.db
    .query("agentThreads")
    .withIndex("by_conversation", (q) =>
      q.eq("ownerId", ownerId).eq("draftKey", draftKey).eq("conversationKey", conversationKey),
    )
    .unique();
}
export function cardsFor(ctx: QueryCtx, { ownerId, draftKey }: Scope) {
  return ctx.db
    .query("agentCards")
    .withIndex("by_draft", (q) => q.eq("ownerId", ownerId).eq("draftKey", draftKey))
    .collect();
}

export function conversationCards(cards: Doc<"agentCards">[], thread: Doc<"agentThreads"> | null) {
  // Only existing threads without a selection inherit the old project switches.
  const disabled = thread ? thread.disabledCardIds : [];
  return cards.map((card) => ({
    ...card,
    enabled: disabled === undefined ? card.enabled !== false : !disabled.includes(card._id),
  }));
}

export function historyFor(ctx: QueryCtx, { ownerId, draftKey, conversationKey }: ConversationScope) {
  return ctx.db
    .query("agentTurns")
    .withIndex("by_draft", (q) =>
      q.eq("ownerId", ownerId).eq("draftKey", draftKey).eq("conversationKey", conversationKey),
    )
    .order("desc");
}
export async function annotatedTurn(ctx: QueryCtx, scope: ConversationScope, id: Id<"agentTurns">) {
  const turn = await ctx.db.get(id);
  if (
    turn?.ownerId === scope.ownerId && turn.draftKey === scope.draftKey &&
    turn.conversationKey === scope.conversationKey && turn.plan &&
    (turn.status === "applied" || (turn.status === "dismissed" && turn.outputs.length > 0))
  ) return turn;
}
export async function threadFor(
  ctx: MutationCtx, scope: ConversationScope, initialSettings?: Doc<"agentThreads">["settings"],
  disabledCardIds: Id<"agentCards">[] = [],
) {
  const thread = await findThread(ctx, scope);
  if (thread) {
    if (initialSettings) throw new ConvexError("Cette conversation existe déjà.");
    return thread;
  }
  if (initialSettings && (!scope.conversationKey || !isUuid(scope.conversationKey))) throw new ConvexError("Conversation invalide.");
  if (!initialSettings && scope.conversationKey !== undefined) throw new ConvexError("Conversation introuvable.");
  const defaults = await initialOptions(ctx, scope.ownerId);
  const settings = initialSettings ? optionsSchema.parse(initialSettings) : defaults;
  if (initialSettings) await checkModelSelection(ctx, scope.ownerId, defaults, settings);
  const id = await ctx.db.insert("agentThreads", { ...scope, settings, disabledCardIds, pageId: initialSettings ? null : undefined });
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
  if (thread.archivedAt !== undefined) throw new ConvexError("Restaurez la conversation pour continuer.");
  return { thread, turn };
}
