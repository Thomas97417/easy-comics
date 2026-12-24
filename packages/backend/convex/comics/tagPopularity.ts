import { v } from "convex/values";
import type { SeriesTag } from "../../series-tags";
import { internal } from "../_generated/api";
import { internalMutation, internalQuery, type ActionCtx, type QueryCtx } from "../_generated/server";
import { decodeTotals, encodeTotals, type Counts } from "./tagTotalStorage";

const cacheDurationMs = 6 * 60 * 60 * 1000;
const leaseDuration = 60_000;
type Total = { tag: SeriesTag; count: number };
const entries = (counts: Counts): Total[] => Array.from(counts, ([tag, count]) => ({ tag, count }));

function cacheRow(ctx: QueryCtx) {
  return ctx.db.query("weeklyTagCache").unique();
}

export async function snapshot(ctx: QueryCtx) {
  const row = await cacheRow(ctx);
  return { page: row ? entries(decodeTotals(row.totals)) : [], expiresAt: row?.expiresAt ?? 0 };
}

// Seule la visite qui obtient le verrou lit les compteurs. Après une interruption
// de l’action, une prochaine visite peut reprendre le calcul au bout d’une minute.
export const claim = internalMutation({
  args: {},
  handler: async ctx => {
    const row = await cacheRow(ctx);
    const now = Date.now();
    if (row && row.expiresAt > now) return null;
    if (row?.refreshingSince !== undefined && row.refreshingSince + leaseDuration > now) return null;
    if (row) await ctx.db.patch(row._id, { refreshingSince: now });
    else await ctx.db.insert("weeklyTagCache", { totals: new ArrayBuffer(0), expiresAt: 0, refreshingSince: now });
    return now;
  },
});

export const finish = internalMutation({
  args: { lease: v.number(), totals: v.optional(v.bytes()) },
  handler: async (ctx, { lease, totals }) => {
    const row = await cacheRow(ctx);
    if (!row || row.refreshingSince !== lease) return false;
    await ctx.db.patch(row._id, {
      refreshingSince: undefined,
      ...(totals !== undefined && { totals, expiresAt: Date.now() + cacheDurationMs }),
    });
    return true;
  },
});

// Les deux plages disjointes couvrent les séries actives avant et après
// le changement de format. Les chapitres et séries sans vues sont hors index utile.
export const batch = internalQuery({
  args: { cursor: v.union(v.null(), v.string()), legacy: v.boolean() },
  handler: async (ctx, { cursor, legacy }) => {
    const result = await ctx.db.query("comicViewCounts")
      .withIndex("by_weekly_series", q => legacy
        ? q.eq("weeklyTags", undefined).gt("countedTags", undefined)
        : q.gt("weeklyTags", undefined))
      .paginate({ cursor, numItems: 512 });
    const counts: Counts = new Map();
    for (const row of result.page) {
      if (!row.weeklyCount) continue;
      for (const tag of new Set(row.weeklyTags ?? row.countedTags)) {
        counts.set(tag, (counts.get(tag) ?? 0) + row.weeklyCount);
      }
    }
    return { totals: encodeTotals(counts), next: result.isDone ? null : result.continueCursor };
  },
});

export async function refresh(ctx: ActionCtx, lease: number, previous: Total[]): Promise<Total[] | null> {
  const worker = internal.comics.tagPopularity;
  const counts: Counts = new Map();
  try {
    for (const legacy of [false, true]) {
      let cursor: string | null = null;
      do {
        const part: { totals: ArrayBuffer; next: string | null } = await ctx.runQuery(worker.batch, { cursor, legacy });
        for (const [tag, count] of decodeTotals(part.totals)) counts.set(tag, (counts.get(tag) ?? 0) + count);
        cursor = part.next;
      } while (cursor !== null);
    }
    const saved = await ctx.runMutation(worker.finish, { lease, totals: encodeTotals(counts) });
    return saved ? entries(counts) : null;
  } catch (error) {
    console.error("Échec du calcul des tags populaires", error);
    await ctx.runMutation(worker.finish, { lease });
    return previous;
  }
}
