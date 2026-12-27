import type { PaginationOptions } from "convex/server";
import { addTotals, byPeriod, emptyTotals, historyDays } from "../../creator-metrics";
import { dayMs, utcDay } from "../../time";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { creatorByUser } from "./creatorProfile";
import { getViewCounter } from "./views";

type Args = { paginationOpts: PaginationOptions; today: number };
const empty = { page: [] as never[], isDone: true, continueCursor: "" };

async function mine(ctx: QueryCtx) {
  const user = await authComponent.safeGetAuthUser(ctx);
  return user && creatorByUser(ctx, user._id);
}

// Le jour demandé renouvelle l’abonnement à minuit. Le serveur borne toujours la période.
function endDay(requested: number) {
  const now = utcDay(Date.now());
  return requested === now - 1 ? requested : now;
}

export async function audience(ctx: QueryCtx, args: Args) {
  const creator = await mine(ctx);
  if (!creator) return empty;
  const day = endDay(args.today);
  const result = await ctx.db.query("creatorFollows").withIndex("by_creator", q =>
    q.eq("creatorId", creator._id).gte("_creationTime", (day + 1 - historyDays) * dayMs)
      .lt("_creationTime", (day + 1) * dayMs)).paginate(args.paginationOpts);
  // Les désabonnements sont déjà exclus de cette table. Aucune identité ne quitte le serveur.
  const counts = byPeriod(period => result.page.reduce((count, row) =>
    count + Number(utcDay(row._creationTime) > day - period), 0));
  return { ...result, page: [counts] };
}

function summarize(rows: Doc<"chapterDays">[], today: number) {
  return byPeriod(period => {
    const totals = emptyTotals();
    const stops: number[] = [];
    for (const row of rows) {
      if (row.day <= today - period) continue;
      addTotals(totals, row);
      row.stops.forEach((count, page) => { stops[page] = (stops[page] ?? 0) + count; });
    }
    return { ...totals, stops };
  });
}

export async function dashboard(ctx: QueryCtx, args: Args) {
  const creator = await mine(ctx);
  if (!creator) return empty;
  const today = endDay(args.today);
  const result = await ctx.db.query("publications").withIndex("by_creator_and_visibility", q =>
    q.eq("creatorId", creator._id).eq("isPrivate", undefined)).order("desc")
    .paginate({ ...args.paginationOpts, numItems: Math.min(16, args.paginationOpts.numItems) });

  const page = await Promise.all(result.page.map(async chapter => {
    const [rows, counter, series] = await Promise.all([
      ctx.db.query("chapterDays").withIndex("by_chapter_day", q =>
        q.eq("publicationId", chapter._id).gt("day", today - historyDays).lte("day", today)).take(historyDays),
      getViewCounter(ctx, chapter._id),
      chapter.seriesId && ctx.db.get(chapter.seriesId),
    ]);
    return {
      _id: chapter._id, title: chapter.title, chapter: chapter.chapter, webtoon: !!chapter.webtoon,
      series: series ? { _id: series._id, title: series.title } : null,
      since: creator.analyticsSince, allTime: counter?.count ?? 0,
      daily: rows.map(({ day, views }) => ({ day, views })),
      totals: summarize(rows, today),
    };
  }));
  return { ...result, page };
}
