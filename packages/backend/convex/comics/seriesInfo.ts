import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { v } from "convex/values";
import { seriesStatuses } from "../../series-tags";

export const releaseInfo = v.object({
  status: v.union(...seriesStatuses.map((status) => v.literal(status))),
  frequency: v.string(),
});

// Les notes de travail ne font jamais partie des documents du catalogue.
export function findNotes(ctx: QueryCtx, seriesId: Id<"series">) {
  return ctx.db.query("seriesNotes").withIndex("by_series", (q) => q.eq("seriesId", seriesId)).unique();
}

export async function saveNotes(ctx: MutationCtx, seriesId: Id<"series">, ownerId: string, text: string) {
  const previous = await findNotes(ctx, seriesId);
  if (!previous) {
    if (text) await ctx.db.insert("seriesNotes", { seriesId, ownerId, text });
  } else if (!text) await ctx.db.delete(previous._id);
  else if (text !== previous.text) await ctx.db.patch(previous._id, { text });
}
