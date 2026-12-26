import { dayMs } from "../../time";
import { tagsForSeries } from "../../series-tags";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export const viewWindowMs = dayMs;
const weekMs = 7 * viewWindowMs;

type ViewTarget = Id<"publications"> | Id<"series">;

export function getViewCounter(ctx: QueryCtx, targetId: ViewTarget) {
  return ctx.db.query("comicViewCounts").withIndex("by_target", (q) => q.eq("targetId", targetId)).unique();
}

export function getCreatorViews(ctx: QueryCtx, creatorId: Id<"creators">) {
  return ctx.db.query("creatorViewCounts").withIndex("by_creator", (q) => q.eq("creatorId", creatorId)).unique();
}

async function adjustCreatorViews(ctx: MutationCtx, creatorId: Id<"creators">, count: number, weeklyCount: number) {
  const counter = await getCreatorViews(ctx, creatorId);
  if (counter) {
    await ctx.db.patch(counter._id, { count: counter.count + count, weeklyCount: counter.weeklyCount + weeklyCount });
  } else {
    await ctx.db.insert("creatorViewCounts", { creatorId, count, weeklyCount });
  }
}

// Seul l’identifiant du chapitre est nécessaire pour retirer la vue sept jours plus tard.
function scheduleExpiry(ctx: MutationCtx, publicationId: Id<"publications">, viewedAt: number) {
  return ctx.scheduler.runAt(viewedAt + weekMs, internal.comicViews.expireWeeklyView, { publicationId });
}

// Les anciens compteurs n'ont pas de total hebdomadaire. Les initialiser une seule fois,
// y compris si une lecture ou un changement de visibilité précède la migration.
export async function initializeChapterViews(
  ctx: MutationCtx, chapter: Doc<"publications">, counter: Doc<"comicViewCounts">,
) {
  if (counter.weeklyCount !== undefined) return counter.weeklyCount;

  const recent = await ctx.db.query("recentChapterViews")
    .withIndex("by_publication_and_visitor", (q) => q.eq("publicationId", chapter._id))
    .collect();
  const active = recent.filter((view) => view._creationTime > Date.now() - weekMs);
  for (const view of active) await scheduleExpiry(ctx, chapter._id, view._creationTime);
  await ctx.db.patch(counter._id, { weeklyCount: active.length });
  if (!chapter.isPrivate) await adjustCreatorViews(ctx, chapter.creatorId, counter.count, active.length);
  return active.length;
}

// Le compteur de la série est déjà lu à chaque nouvelle vue. Ses tags ne sont
// nécessaires que tant qu'au moins une lecture publique date de moins de sept jours.
async function adjustSeriesViews(ctx: MutationCtx, seriesId: Id<"series">, weeklyDelta: number, lifetimeDelta = 0) {
  const counter = await getViewCounter(ctx, seriesId);
  const count = (counter?.count ?? 0) + lifetimeDelta;
  const weeklyCount = Math.max(0, (counter?.weeklyCount ?? 0) + weeklyDelta);
  // Une lecture ordinaire ne doit pas déplacer une série d'une plage de l'index
  // à l'autre pendant que le classement est en cours de calcul.
  if (weeklyCount && counter && (counter.weeklyTags ?? counter.countedTags)) {
    await ctx.db.patch(counter._id, { count, weeklyCount });
    return count;
  }
  let weeklyTags;
  if (weeklyCount) {
    const series = await ctx.db.get(seriesId);
    weeklyTags = series ? tagsForSeries(series) : [];
  }
  if (counter) await ctx.db.patch(counter._id, { count, weeklyCount, weeklyTags, countedTags: undefined });
  else await ctx.db.insert("comicViewCounts", { targetId: seriesId, count, weeklyCount, weeklyTags });
  return count;
}

export async function indexPublication(ctx: MutationCtx, chapter: Doc<"publications">) {
  if (chapter.catalogIndexed || !chapter.seriesId) return false;
  await ctx.db.patch(chapter._id, { catalogIndexed: true });
  if (!chapter.isPrivate) {
    const series = await ctx.db.get(chapter.seriesId);
    if (!series) return false;
    if (!series.webtoon) await ctx.db.patch(series._id, { publicPageCount: (series.publicPageCount ?? 0) + chapter.pages.length });
    const counter = await getViewCounter(ctx, chapter._id);
    const weekly = counter && await initializeChapterViews(ctx, chapter, counter);
    if (weekly) await adjustSeriesViews(ctx, series._id, weekly);
  }
  return true;
}

export async function recordChapterView(ctx: MutationCtx, chapter: Doc<"publications">) {
  const counter = await getViewCounter(ctx, chapter._id);
  if (counter) {
    const weeklyCount = await initializeChapterViews(ctx, chapter, counter);
    await ctx.db.patch(counter._id, { count: counter.count + 1, weeklyCount: weeklyCount + 1 });
  } else {
    await ctx.db.insert("comicViewCounts", { targetId: chapter._id, count: 1, weeklyCount: 1 });
  }
  await adjustCreatorViews(ctx, chapter.creatorId, 1, 1);
  await scheduleExpiry(ctx, chapter._id, Date.now());

  if (chapter.seriesId) {
    const count = await adjustSeriesViews(ctx, chapter.seriesId, 1, 1);
    return { seriesId: chapter.seriesId, count };
  }
}

export async function expireChapterView(ctx: MutationCtx, publicationId: Id<"publications">) {
  const counter = await getViewCounter(ctx, publicationId);
  if (!counter?.weeklyCount) return;
  await ctx.db.patch(counter._id, { weeklyCount: counter.weeklyCount - 1 });
  const chapter = await ctx.db.get(publicationId);
  if (chapter && !chapter.isPrivate) {
    await adjustCreatorViews(ctx, chapter.creatorId, 0, -1);
    if (chapter.catalogIndexed && chapter.seriesId) await adjustSeriesViews(ctx, chapter.seriesId, -1);
  }
}

export async function changeCreatorVisibility(ctx: MutationCtx, chapter: Doc<"publications">, published: boolean) {
  const counter = await getViewCounter(ctx, chapter._id);
  if (!counter) return;
  const weeklyCount = await initializeChapterViews(ctx, chapter, counter);
  const sign = published ? 1 : -1;
  if (chapter.seriesId && weeklyCount) await adjustSeriesViews(ctx, chapter.seriesId, sign * weeklyCount);
  await adjustCreatorViews(ctx, chapter.creatorId, sign * counter.count, sign * weeklyCount);
}
