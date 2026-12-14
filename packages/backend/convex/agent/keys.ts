import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation, mutation, query } from "../_generated/server";
import { requireComicUser } from "../comics/shared";
import { directKeyFor, directKeysFor, openRouterKeyFor, providerAccess } from "./credentials";
import { directProvider } from "./tables";

export const connection = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireComicUser(ctx);
    const { connections, keyHash } = await providerAccess(ctx, user._id);
    return {
      connected: connections.openrouter,
      keyHash,
      gemini: connections.gemini || undefined,
      openai: connections.openai || undefined,
    };
  },
});

export const disconnect = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireComicUser(ctx);
    const key = await openRouterKeyFor(ctx, user._id);
    if (key) await ctx.db.delete(key._id);
  },
});

export const disconnectDirect = mutation({
  args: { provider: directProvider },
  handler: async (ctx, { provider }) => {
    const user = await requireComicUser(ctx);
    const key = await directKeyFor(ctx, user._id, provider);
    if (key) await ctx.db.delete(key._id);
  },
});

export const storeDirect = internalMutation({
  args: { provider: directProvider, sealed: v.string() },
  handler: async (ctx, { provider, sealed }) => {
    const user = await requireComicUser(ctx);
    const existing = await directKeyFor(ctx, user._id, provider);
    if (existing) await ctx.db.patch(existing._id, { sealed });
    else await ctx.db.insert("agentProviderKeys", { ownerId: user._id, provider, sealed });
  },
});

// Remove access first. Purge large histories in bounded batches so account deletion stays fast.
export const removeUser = internalMutation({
  args: { ownerId: v.string() },
  handler: async (ctx, { ownerId }): Promise<void> => {
    const key = await openRouterKeyFor(ctx, ownerId);
    if (key) await ctx.db.delete(key._id);
    for (const direct of await directKeysFor(ctx, ownerId).collect()) await ctx.db.delete(direct._id);
    for (const table of ["agentTurns", "agentCards", "agentThreads"] as const) {
      const batch = await ctx.db
        .query(table)
        .withIndex("by_draft", (q) => q.eq("ownerId", ownerId))
        .take(10);
      for (const item of batch) await ctx.db.delete(item._id);
      if (batch.length === 10) {
        await ctx.scheduler.runAfter(0, internal.agent.keys.removeUser, { ownerId });
        return;
      }
    }
    const notifications = await ctx.db.query("comicNotifications")
      .withIndex("by_recipient_and_date", (q) => q.eq("recipientId", ownerId))
      .take(32);
    for (const notification of notifications) await ctx.db.delete(notification._id);
    if (notifications.length === 32) {
      await ctx.scheduler.runAfter(0, internal.agent.keys.removeUser, { ownerId });
      return;
    }
    const files = await ctx.db
      .query("agentFiles")
      .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
      .take(32);
    for (const file of files) {
      await ctx.storage.delete(file.storage);
      await ctx.db.delete(file._id);
    }
    if (files.length === 32) await ctx.scheduler.runAfter(0, internal.agent.keys.removeUser, { ownerId });
  },
});

export const start = internalMutation({
  args: { ownerId: v.string(), state: v.string(), verifier: v.string() },
  handler: async (ctx, { ownerId, state, verifier }) => {
    const key = await openRouterKeyFor(ctx, ownerId);
    const pending = { state, verifier, expires: Date.now() + 600_000 };
    if (key) await ctx.db.patch(key._id, { pending });
    else await ctx.db.insert("agentKeys", { ownerId, pending });
  },
});

export const consume = internalMutation({
  args: { ownerId: v.string(), state: v.string() },
  handler: async (ctx, { ownerId, state }) => {
    const key = await openRouterKeyFor(ctx, ownerId);
    if (!key?.pending || key.pending.state !== state || key.pending.expires <= Date.now()) {
      throw new ConvexError("Connexion expirée ou déjà utilisée.");
    }
    await ctx.db.patch(key._id, { pending: undefined });
    return { id: key._id, verifier: key.pending.verifier };
  },
});

export const save = internalMutation({
  args: { id: v.id("agentKeys"), sealed: v.string(), keyHash: v.string() },
  handler: async (ctx, { id, ...data }) => {
    const existing = await ctx.db.get(id);
    if (!existing || existing.pending) throw new ConvexError("Connexion annulée.");
    await ctx.db.patch(id, data);
  },
});
