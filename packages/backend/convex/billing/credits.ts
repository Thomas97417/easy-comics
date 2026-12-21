import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type Topup = Doc<"trameTopups">;
type Part = { topupId?: Id<"trameTopups">; amount: number };
type Hold = NonNullable<Doc<"agentTurns">["reservation"]>;

export function creditLeft(row: Topup) {
  const grant = row.refunded && row.net ? Math.floor(row.credit * (row.net - row.refunded) / row.net) : row.credit;
  return Math.max(0, grant - row.spent);
}

export async function activeCredits(ctx: QueryCtx, ownerId: string, at: number) {
  // Pending checkouts have no expiry. This range only contains purchases from the last 90 days.
  const rows = await ctx.db.query("trameTopups")
    .withIndex("by_owner_expiry", q => q.eq("ownerId", ownerId).gt("expiresAt", at)).collect();
  return rows.filter(row => row.paidAt && row.paidAt <= at && (!row.refunded || row.refunded < row.net!));
}

export function creditSummary(rows: Topup[], budget: number, periodEnd: number) {
  // Keep spent packs in the denominator until expiry. Finishing the first
  // of two equal packs should leave the ring at 50%, not refill it to 100%.
  const usable = rows.filter(row => creditLeft(row) > 0);
  if (!usable.length) return;
  const amount = rows.reduce((sum, row) => sum + creditLeft(row), 0);
  const initial = rows.reduce((sum, row) => sum + row.credit, 0);
  return {
    remaining: 100 * amount / initial,
    equivalent: 100 * amount / budget,
    refreshAt: rows[0].expiresAt!,
    expiresAt: usable[0].expiresAt!,
    first: usable[0].expiresAt! < periodEnd,
    count: usable.length,
  };
}

// Spend the earliest expiry first, preferring the subscription on ties.
// Store the exact ordered split so a cheaper response releases the last part first.
export async function allocate(
  ctx: MutationCtx, amount: number, monthly: number, periodEnd: number, rows: Topup[],
) {
  const sources = [
    { expiresAt: periodEnd, row: null },
    ...rows.map(row => ({ expiresAt: row.expiresAt!, row })),
  ].sort((a, b) => a.expiresAt - b.expiresAt);
  const parts: Part[] = [];
  let included = 0;
  let left = amount;
  for (const { row } of sources) {
    if (!left) break;
    const debit = Math.min(left, row ? creditLeft(row) : monthly);
    if (!debit) continue;
    if (row) await ctx.db.patch(row._id, { spent: row.spent + debit });
    else included = debit;
    parts.push({ topupId: row?._id, amount: debit });
    left -= debit;
  }
  // An actual cost higher than all available funds stays on the original
  // monthly counter. Never generate an extra charge or a negative top-up.
  return { parts, included: included + left };
}

export async function reconcile(ctx: MutationCtx, hold: Hold, actual: number) {
  const account = await ctx.db.get(hold.usageId);
  if (!account) return;
  const samePeriod = "periodStart" in hold
    ? account.periodStart === hold.periodStart : account.weekStart === hold.weekStart;
  const allocation = "allocation" in hold ? hold.allocation : undefined;
  let delta = actual - hold.amount;
  if (allocation && delta < 0) {
    let release = -delta;
    delta = 0;
    for (const part of [...allocation.parts].reverse()) {
      if (!release) break;
      const amount = Math.min(part.amount, release);
      if (part.topupId) {
        const row = await ctx.db.get(part.topupId);
        if (row) await ctx.db.patch(row._id, { spent: Math.max(0, row.spent - amount) });
      } else delta -= amount;
      release -= amount;
    }
  } else if (allocation && delta > 0 && samePeriod) {
    const { at, budget, periodEnd } = allocation;
    const rows = await activeCredits(ctx, account.ownerId, at);
    const monthly = Math.max(0, budget - account.chat - account.images);
    delta = (await allocate(ctx, delta, monthly, periodEnd, rows)).included;
  }
  if (samePeriod && delta) {
    await ctx.db.patch(account._id, { [hold.bucket]: Math.max(0, account[hold.bucket] + delta) });
  }
}
