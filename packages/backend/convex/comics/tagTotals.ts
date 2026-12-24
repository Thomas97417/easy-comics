import type { SeriesTag } from "../../series-tags";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { decodeTotals, encodeTotals, type Counts } from "./tagTotalStorage";

// Le document 0 ne contient que les nombres de séries publiques par tag.
function usageRow(ctx: QueryCtx) {
  return ctx.db.query("tagTotals").withIndex("by_bucket", q => q.eq("bucket", 0)).unique();
}

function increment(counts: Counts, tag: SeriesTag, delta: number) {
  const next = (counts.get(tag) ?? 0) + delta;
  if (next === 0) counts.delete(tag);
  else counts.set(tag, next);
}

async function apply(ctx: MutationCtx, changes: Counts) {
  if (!changes.size) return;
  const row = await usageRow(ctx);
  const counts = row ? decodeTotals(row.totals) : new Map<SeriesTag, number>();
  for (const [tag, delta] of changes) increment(counts, tag, delta);
  const totals = encodeTotals(counts);
  if (!row) await ctx.db.insert("tagTotals", { bucket: 0, totals });
  else if (!counts.size) await ctx.db.delete(row._id);
  else await ctx.db.patch(row._id, { totals });
}

// Une série qui change de format ou de longueur sans changer de tags ne coûte rien ici.
export async function changeTagUsage(ctx: MutationCtx, previous: SeriesTag[], next: SeriesTag[]) {
  const changes: Counts = new Map();
  for (const tag of previous) increment(changes, tag, -1);
  for (const tag of next) increment(changes, tag, 1);
  await apply(ctx, changes);
}

export function pendingUsage(ctx: QueryCtx) {
  return ctx.db.query("seriesTagCombinations").withIndex("by_summed", q => q.eq("summed", undefined));
}

export async function usageTotals(ctx: QueryCtx) {
  const row = await usageRow(ctx);
  return row ? Array.from(decodeTotals(row.totals), ([tag, count]) => ({ tag, count })) : [];
}

export async function migrateTagTotals(ctx: MutationCtx) {
  const limit = 128;
  const groups = await pendingUsage(ctx).take(limit);
  const usage: Counts = new Map();
  for (const group of groups) {
    for (const tag of new Set(group.tags)) increment(usage, tag, group.count);
    await ctx.db.patch(group._id, { summed: true });
  }
  await apply(ctx, usage);

  // L'ancien classement réparti sur 16 documents n'est plus consulté.
  const obsolete = await ctx.db.query("tagTotals").withIndex("by_bucket", q => q.gt("bucket", 0)).take(16);
  for (const row of obsolete) await ctx.db.delete(row._id);
  return { groups: groups.length, hasMore: groups.length === limit };
}
