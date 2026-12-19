import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { chapterSeries, findProjectByDraft } from "../comics/shared";

type Scope = { ownerId: string; draftKey: string };
export type CardSeries = Pick<Doc<"series">, "_id" | "ownerId" | "title">;

// Only a local, unsaved chapter needs a client hint. Publication takes priority
// over the series that was originally saved in the draft.
export async function cardSeries(ctx: QueryCtx, { ownerId, draftKey }: Scope, hint?: string) {
  const project = await findProjectByDraft(ctx, ownerId, draftKey);
  const published = project?.publicationId && await ctx.db.get(project.publicationId);
  const id = project ? published?.seriesId ?? project.scheduled?.seriesId ?? project.targetSeries : hint;
  return id ? chapterSeries(ctx, id, ownerId) : null;
}

export function draftCards(ctx: QueryCtx, { ownerId, draftKey }: Scope) {
  return ctx.db.query("agentCards")
    .withIndex("by_draft", (q) => q.eq("ownerId", ownerId).eq("draftKey", draftKey))
    .collect();
}

// Promote only unshared cards. Changing a publication destination must never
// copy the contents of another series into the new one.
export async function shareDraftCards(ctx: MutationCtx, scope: Scope, seriesId: Id<"series">) {
  const cards = await draftCards(ctx, scope);
  for (const card of cards) {
    if (!card.seriesId) await ctx.db.patch(card._id, { seriesId });
  }
}

export async function shareSavedCards(ctx: MutationCtx, scope: Scope) {
  const series = await cardSeries(ctx, scope);
  if (series) await shareDraftCards(ctx, scope, series._id);
}

// Read the owner's pre-upgrade cards immediately, even for chapters that
// haven't been reopened yet. Resolve each distinct draft only once.
export async function legacyCards(ctx: QueryCtx, ownerId: string, storiesOnly = false) {
  const cards = await ctx.db.query("agentCards").withIndex("by_series", (q) => {
    const pending = q.eq("ownerId", ownerId).eq("seriesId", undefined);
    return storiesOnly ? pending.eq("kind", "story") : pending;
  }).collect();
  const keys = [...new Set(cards.map((card) => card.draftKey))];
  const ids = await Promise.all(keys.map(async (draftKey) =>
    [draftKey, (await cardSeries(ctx, { ownerId, draftKey }))?._id ?? null] as const));
  const byDraft = new Map(ids);
  return cards.map((card) => ({ ...card, seriesId: byDraft.get(card.draftKey) ?? null }));
}

export async function seriesCards(
  ctx: QueryCtx, series: CardSeries, pending: Awaited<ReturnType<typeof legacyCards>>, storiesOnly = false,
) {
  const shared = await ctx.db.query("agentCards").withIndex("by_series", (q) => {
    const range = q.eq("ownerId", series.ownerId).eq("seriesId", series._id);
    return storiesOnly ? range.eq("kind", "story") : range;
  }).collect();
  return [...shared, ...pending.filter((card) => card.seriesId === series._id)]
    .sort((a, b) => a._creationTime - b._creationTime);
}
