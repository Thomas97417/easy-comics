import type { MutationCtx, QueryCtx } from "../_generated/server";

import { dayMs } from "../../time";
export { dayMs };

function ceiling(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback;
  const n = Number(value);
  // Une configuration erronée doit seulement suspendre les alertes.
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}

// Compter les envois acceptés par la file Resend, y compris ceux d’authentification.
// Le jour UTC courant et les 30 précédents couvrent aussi les mois de facturation décalés.
export async function alertBudget(ctx: QueryCtx) {
  const day = Math.floor(Date.now() / dayMs);
  const recent = await ctx.db.query("emailUsage")
    .withIndex("by_day", q => q.gte("day", day - 30).lte("day", day)).take(31);
  const today = recent.find(row => row.day === day)?.count ?? 0;
  const month = recent.reduce((sum, row) => sum + row.count, 0);
  return Math.max(0, Math.min(
    ceiling(process.env.CHAPTER_EMAIL_DAILY_LIMIT, 80) - today,
    ceiling(process.env.CHAPTER_EMAIL_MONTHLY_LIMIT, 2400) - month,
  ));
}

export async function countEmails(ctx: MutationCtx, count: number) {
  if (!count) return;
  const day = Math.floor(Date.now() / dayMs);
  const current = await ctx.db.query("emailUsage").withIndex("by_day", q => q.eq("day", day)).unique();
  if (current) await ctx.db.patch(current._id, { count: current.count + count });
  else await ctx.db.insert("emailUsage", { day, count });
}
