import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { requireComicUser, seriesCover, seriesFollow } from "./comics/shared";
import { publicChapterCount } from "./comics/visibility";
import { rateLimiter } from "./rateLimits";

export function emailPreference(ctx: QueryCtx, userId: string) {
  return ctx.db.query("chapterEmailPreferences").withIndex("by_user", q => q.eq("userId", userId)).unique();
}

// L’autorisation générale ne sélectionne aucune série à elle seule.
export const preferences = query({
  args: { seriesId: v.optional(v.id("series")) },
  handler: async (ctx, { seriesId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return null;
    const [preference, follow] = await Promise.all([
      emailPreference(ctx, user._id),
      seriesId && seriesFollow(ctx, seriesId, user._id),
    ]);
    return { enabled: preference?.enabled ?? true, subscribed: !!follow?.chapterEmail, verified: user.emailVerified };
  },
});

export const followedSeries = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return { page: [], isDone: true, continueCursor: "" };
    // L’ordre des suivis reste stable quand une cloche change d’état.
    const follows = await ctx.db.query("seriesLikes")
      .withIndex("by_user", q => q.eq("userId", user._id))
      .order("desc").paginate(paginationOpts);
    const rows = await Promise.all(follows.page.map(async ({ seriesId, chapterEmail }) => {
      const series = await ctx.db.get(seriesId);
      if (!series || !publicChapterCount(series)) return null;
      const [creator, cover] = await Promise.all([
        series.creatorId ? ctx.db.get(series.creatorId) : null,
        series.coverIsPrivate ? null : seriesCover(ctx, series, "search"),
      ]);
      return {
        _id: seriesId, title: series.title, creator: creator?.name ?? null, cover,
        own: series.ownerId === user._id, subscribed: !!chapterEmail,
      };
    }));
    return { ...follows, page: rows.filter(row => row !== null) };
  },
});

export const setEnabled = mutation({
  args: { enabled: v.boolean() },
  handler: async (ctx, { enabled }) => {
    const { _id: userId } = await requireComicUser(ctx);
    const current = await emailPreference(ctx, userId);
    if ((current?.enabled ?? true) === enabled) return;
    await rateLimiter.limit(ctx, "reaction", { key: userId, throws: true });
    const data = { enabled, changedAt: Date.now() };
    if (current) await ctx.db.patch(current._id, data);
    else await ctx.db.insert("chapterEmailPreferences", { userId, ...data });
  },
});

export const setSeries = mutation({
  args: { seriesId: v.id("series"), subscribed: v.boolean() },
  handler: async (ctx, { seriesId, subscribed }) => {
    const user = await requireComicUser(ctx);
    const follow = await seriesFollow(ctx, seriesId, user._id);
    if (!follow) throw new ConvexError("Suivez cette série pour activer les alertes.");
    if (!!follow.chapterEmail === subscribed) return;
    if (subscribed) {
      const series = await ctx.db.get(seriesId);
      if (!series || !publicChapterCount(series) || series.ownerId === user._id) {
        throw new ConvexError("Les alertes sont indisponibles pour cette série.");
      }
      if (!user.emailVerified) throw new ConvexError("Vérifiez votre adresse e-mail pour recevoir les alertes.");
      if ((await emailPreference(ctx, user._id))?.enabled === false) {
        throw new ConvexError("Réactivez les alertes par e-mail dans l’onglet « Séries suivies » des notifications.");
      }
    }
    await rateLimiter.limit(ctx, "reaction", { key: user._id, throws: true });
    await ctx.db.patch(follow._id, {
      chapterEmail: subscribed ? { since: Date.now(), token: crypto.randomUUID() } : undefined,
    });
  },
});

// Un lien ne peut annuler que l’inscription qui l’a créé, même après réabonnement.
export const unsubscribe = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const follow = await ctx.db.query("seriesLikes").withIndex("by_email_token", q => q.eq("chapterEmail.token", token)).unique();
    if (follow) await ctx.db.patch(follow._id, { chapterEmail: undefined });
  },
});

export const removeUser = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const preference = await emailPreference(ctx, userId);
    if (preference) await ctx.db.delete(preference._id);
    const batch = await ctx.db.query("seriesLikes")
      .withIndex("by_user_and_email", q => q.eq("userId", userId).gt("chapterEmail.since", undefined)).take(128);
    for (const follow of batch) await ctx.db.patch(follow._id, { chapterEmail: undefined });
    if (batch.length === 128) await ctx.scheduler.runAfter(0, internal.chapterAlerts.removeUser, { userId });
  },
});
