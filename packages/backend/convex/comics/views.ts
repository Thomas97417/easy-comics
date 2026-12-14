import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type ViewTarget = Id<"publications"> | Id<"series">;

export function getViewCounter(ctx: QueryCtx, targetId: ViewTarget) {
  return ctx.db.query("comicViewCounts").withIndex("by_target", (q) => q.eq("targetId", targetId)).unique();
}

export async function incrementViewCounter(ctx: MutationCtx, targetId: ViewTarget) {
  const counter = await getViewCounter(ctx, targetId);
  if (counter) {
    await ctx.db.patch(counter._id, { count: counter.count + 1 });
  } else {
    await ctx.db.insert("comicViewCounts", { targetId, count: 1 });
  }
}
