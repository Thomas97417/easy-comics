import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { closureFields, prepareClosure as rememberChoice } from "./comics/closureChoices";
import { closeAccount as cleanAccount } from "./comics/closure";

export const prepareClosure = internalMutation({ args: closureFields, handler: rememberChoice });
export const closeAccount = internalMutation({ args: closureFields, handler: cleanAccount });

function countsFor(ctx: QueryCtx, ownerId: string) {
  return ctx.db.query("comicCreationCounts").withIndex("by_owner", (q) => q.eq("ownerId", ownerId)).unique();
}

function uncounted(ctx: QueryCtx, ownerId: string, limit: number) {
  return Promise.all([
    ctx.db.query("comicProjects")
      .withIndex("by_owner_and_counted", (q) => q.eq("ownerId", ownerId).eq("counted", undefined))
      .take(limit),
    ctx.db.query("series")
      .withIndex("by_owner_and_counted", (q) => q.eq("ownerId", ownerId).eq("counted", undefined))
      .take(limit),
  ]);
}

// Les nouvelles créations et les anciennes entrent une seule fois dans le total.
// Une publication déjà comptée ne change que le nombre de projets publics.
async function updateCounts(ctx: MutationCtx, ownerId: string, publishedDelta: number, backfill: boolean) {
  const counts = await countsFor(ctx, ownerId);
  // Pendant la reprise, le prochain lot inclura les créations ajoutées entre-temps.
  if (counts?.pending && !backfill) {
    if (publishedDelta) await ctx.db.patch(counts._id, { published: counts.published + publishedDelta });
    return;
  }
  // Limiter le travail synchrone, y compris pour les imports de plusieurs auteurs.
  const batchSize = backfill ? 128 : 32;
  const [projects, series] = await uncounted(ctx, ownerId, batchSize);
  if (!projects.length && !series.length && !publishedDelta && !counts?.pending) return;

  const pending = projects.length === batchSize || series.length === batchSize;
  const totals = {
    projects: (counts?.projects ?? 0) + projects.length,
    published: (counts?.published ?? 0) + publishedDelta +
      projects.filter((project) => project.publicationId && !project.publicationIsPrivate).length,
    series: (counts?.series ?? 0) + series.length,
    pending,
  };
  await Promise.all([...projects, ...series].map((item) => ctx.db.patch(item._id, { counted: true })));
  if (counts) await ctx.db.patch(counts._id, totals);
  else await ctx.db.insert("comicCreationCounts", { ownerId, ...totals });
  if (pending) await ctx.scheduler.runAfter(0, internal.comicCreations.backfill, { ownerId });
}

export function recordCreations(ctx: MutationCtx, ownerId: string, publishedDelta = 0) {
  return updateCounts(ctx, ownerId, publishedDelta, false);
}

export const backfill = internalMutation({
  args: { ownerId: v.string() },
  handler: (ctx, { ownerId }) => updateCounts(ctx, ownerId, 0, true),
});

export const initializeMine = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (user && !(await countsFor(ctx, user._id))) await recordCreations(ctx, user._id);
  },
});

export const countMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return null;
    const counts = await countsFor(ctx, user._id);
    if (!counts) {
      const [projects, series] = await uncounted(ctx, user._id, 1);
      if (projects.length || series.length) return { needsInitialization: true } as const;
    }
    if (counts?.pending) return null;
    const all = counts?.projects ?? 0;
    const published = counts?.published ?? 0;
    return {
      projects: { all, public: published, private: all - published },
      series: counts?.series ?? 0,
    };
  },
});
