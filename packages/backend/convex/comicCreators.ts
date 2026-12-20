import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { maxCreatorBioLength } from "../comic-file";
import { mutation, query } from "./_generated/server";
import { authComponent } from "./auth";
import { creatorAvatar } from "./comics/avatars";
import { creatorByUser } from "./comics/creatorProfile";
import { comicText, publicCreatorSeries, requireComicUser, seriesCover } from "./comics/shared";
import { rateLimiter } from "./rateLimits";

export const myCreatorId = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return null;
    const creator = await creatorByUser(ctx, user._id);
    return creator?._id ?? null;
  },
});

export const updateBio = mutation({
  args: { bio: v.string() },
  handler: async (ctx, { bio }) => {
    const user = await requireComicUser(ctx);
    const profile = await creatorByUser(ctx, user._id);
    if (!profile) throw new ConvexError("Profil introuvable.");
    await rateLimiter.limit(ctx, "creatorEdit", { key: user._id, throws: true });
    await ctx.db.patch(profile._id, { bio: comicText(bio, maxCreatorBioLength, "La bio") || undefined });
  },
});

export const ranking = query({
  args: { period: v.union(v.literal("week"), v.literal("all")), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { period, paginationOpts }) => {
    const scores = ctx.db.query("creatorViewCounts");
    const ranking = period === "week"
      ? scores.withIndex("by_weekly_count", (q) => q.gt("weeklyCount", 0))
      : scores.withIndex("by_count", (q) => q.gt("count", 0));
    const result = await ranking.order("desc").paginate(paginationOpts);
    const entries = await Promise.all(result.page.map(async ({ creatorId, count, weeklyCount }) => {
      const [profile, series] = await Promise.all([
        ctx.db.get(creatorId),
        publicCreatorSeries(ctx, creatorId).take(3),
      ]);
      if (!profile) return null;
      const [avatar, works] = await Promise.all([
        creatorAvatar(ctx, profile).catch(() => null),
        Promise.all(series.map(async (entry) => ({
          _id: entry._id, title: entry.title, cover: await seriesCover(ctx, entry, "search"),
          featureCover: await seriesCover(ctx, entry),
        }))),
      ]);
      return {
        _id: profile._id,
        name: profile.name,
        avatar,
        bio: profile.bio,
        viewCount: period === "week" ? weeklyCount : count,
        series: works,
      };
    }));
    return { ...result, page: entries.filter((entry) => entry !== null) };
  },
});
