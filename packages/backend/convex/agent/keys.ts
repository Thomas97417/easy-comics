import { deleteFile } from "../files/storage";
import { ConvexError, v } from "convex/values";
import { needsProviderKeyPreview } from "../../agent/key-preview";
import { internal } from "../_generated/api";
import { internalMutation, internalQuery, mutation, query } from "../_generated/server";
import { requireComicUser } from "../comics/shared";
import { rateLimiter } from "../rateLimits";
import { directKeyFor, directKeysFor, missingConnection, openRouterKeyFor, providerAccess, sealedProviderKey } from "./credentials";
import { agentProvider, directKeyPreview, directProvider } from "./tables";

export const forOpenRouterBalance = internalMutation({
  args: {},
  handler: async (ctx) => {
    const { _id: ownerId } = await requireComicUser(ctx);
    const key = await openRouterKeyFor(ctx, ownerId);
    if (!key?.sealed) return null;
    const { ok } = await rateLimiter.limit(ctx, "openRouterBalance", { key: ownerId });
    return ok ? { ownerId, sealed: key.sealed } : null;
  },
});

export const forDictation = internalMutation({
  args: { provider: agentProvider },
  handler: async (ctx, { provider }) => {
    const { _id: ownerId } = await requireComicUser(ctx);
    const sealed = await sealedProviderKey(ctx, ownerId, provider);
    if (!sealed) throw new ConvexError(missingConnection(provider));
    await rateLimiter.limit(ctx, "agentDictation", { key: ownerId, throws: true });
    return { ownerId, sealed };
  },
});

export const connection = query({
  // Clients renew their reactive read at the billing boundary. Time is always server-side.
  args: { refresh: v.optional(v.number()) },
  handler: async (ctx) => {
    const user = await requireComicUser(ctx);
    const { connections, keyHash, balanceRevision, keyPreviews, billing } = await providerAccess(ctx, user._id);
    return {
      connected: connections.openrouter,
      billing,
      keyHash,
      balanceRevision,
      gemini: connections.gemini || undefined,
      openai: connections.openai || undefined,
      keyPreviews,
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
  args: { provider: directProvider, sealed: v.string(), preview: v.optional(directKeyPreview) },
  handler: async (ctx, { provider, ...key }) => {
    const user = await requireComicUser(ctx);
    const existing = await directKeyFor(ctx, user._id, provider);
    if (existing) await ctx.db.patch(existing._id, { sealed: key.sealed, preview: key.preview });
    else await ctx.db.insert("agentProviderKeys", { ownerId: user._id, provider, ...key });
  },
});

export const directKeyWithoutPreview = internalQuery({
  args: { provider: directProvider },
  handler: async (ctx, { provider }) => {
    const user = await requireComicUser(ctx);
    const key = await directKeyFor(ctx, user._id, provider);
    if (!key || !needsProviderKeyPreview(key.preview)) return null;
    return { id: key._id, ownerId: key.ownerId, sealed: key.sealed };
  },
});

export const storeDirectPreview = internalMutation({
  args: { id: v.id("agentProviderKeys"), sealed: v.string(), preview: directKeyPreview },
  handler: async (ctx, { id, sealed, preview }) => {
    const user = await requireComicUser(ctx);
    const key = await ctx.db.get(id);
    // The key may have been replaced or removed while the action decrypted it.
    if (!key || key.ownerId !== user._id || key.sealed !== sealed || !needsProviderKeyPreview(key.preview)) return;
    await ctx.db.patch(id, { preview });
  },
});

// Remove access first. Purge large histories in bounded batches so account deletion stays fast.
export const removeUser = internalMutation({
  args: { ownerId: v.string() },
  handler: async (ctx, { ownerId }): Promise<void> => {
    const key = await openRouterKeyFor(ctx, ownerId);
    if (key) await ctx.db.delete(key._id);
    for (const direct of await directKeysFor(ctx, ownerId).collect()) await ctx.db.delete(direct._id);
    const topups = await ctx.db.query("trameTopups").withIndex("by_owner_expiry", q => q.eq("ownerId", ownerId)).take(32);
    for (const item of topups) await ctx.db.delete(item._id);
    const usage = await ctx.db.query("trameUsage").withIndex("by_owner", (q) => q.eq("ownerId", ownerId)).take(10);
    for (const item of usage) await ctx.db.delete(item._id);
    if (usage.length === 10 || topups.length === 32) {
      await ctx.scheduler.runAfter(0, internal.agent.keys.removeUser, { ownerId });
      return;
    }
    for (const table of ["agentTurns", "agentAttempts", "agentCards", "agentThreads", "agentMemories"] as const) {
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
      await deleteFile(ctx, file.storage);
      await ctx.db.delete(file._id);
    }
    if (files.length === 32) await ctx.scheduler.runAfter(0, internal.agent.keys.removeUser, { ownerId });
  },
});

export const start = internalMutation({
  args: { ownerId: v.string(), state: v.string(), verifier: v.string() },
  handler: async (ctx, { ownerId, state, verifier }) => {
    await rateLimiter.limit(ctx, "openRouterConnect", { key: ownerId, throws: true });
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
