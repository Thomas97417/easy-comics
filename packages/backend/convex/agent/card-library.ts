import { ConvexError } from "convex/values";
import { storyGuideName } from "../../agent/cards";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { cardSeries, draftCards, legacyCards, seriesCards } from "./card-series";
import { mergedGuide } from "./series-guide";

type Scope = { ownerId: string; draftKey: string };
type Card = Omit<Doc<"agentCards">, "_id"> & {
  _id: Id<"agentCards"> | Id<"seriesNotes">;
  mergedCardIds?: Id<"agentCards">[];
};

export async function cardLibrary(ctx: QueryCtx, scope: Scope, hint?: string) {
  const series = await cardSeries(ctx, scope, hint);
  const local = (await draftCards(ctx, scope)).filter((card) => !card.seriesId);
  if (!series) return { cards: local, series: null, guide: null, pending: [], incoming: [] };

  const pending = await legacyCards(ctx, scope.ownerId);
  const shared = await seriesCards(ctx, series, pending);
  const known = new Set(shared.map((card) => card._id));
  // An older chapter may still be local, without a corresponding comicProject.
  const incoming = local.filter((card) => !known.has(card._id));
  const all = [...shared, ...incoming];
  const guide = await mergedGuide(ctx, series, all);
  const cards: Card[] = all.filter((card) => card.kind !== "story");
  const source = guide.notes ?? guide.originals[0];
  if (source) cards.unshift({
    ...scope, _id: source._id, _creationTime: source._creationTime, seriesId: series._id,
    kind: "story", name: storyGuideName, description: guide.text, mergedCardIds: guide.mergedCardIds,
  });
  return { cards, series, guide, pending, incoming };
}

export async function writableLibrary(ctx: MutationCtx, scope: Scope, hint?: string) {
  const library = await cardLibrary(ctx, scope, hint);
  if (hint && hint !== library.series?._id)
    throw new ConvexError("La série a changé. Vérifiez les références avant de continuer.");
  if (library.series) {
    // Index legacy references in small batches on normal writes. Card IDs
    // stay stable, including in the disabled lists of existing threads.
    for (const card of library.pending.slice(0, 64)) {
      if (card.draftKey !== scope.draftKey || card.seriesId)
        await ctx.db.patch(card._id, { seriesId: card.seriesId });
    }
    for (const card of library.incoming) await ctx.db.patch(card._id, { seriesId: library.series._id });
  }
  return library;
}

export function conversationCards(cards: Card[], thread: Doc<"agentThreads"> | null) {
  const disabled = thread ? thread.disabledCardIds : [];
  return cards.map((card) => ({
    ...card,
    enabled: disabled === undefined
      ? card.draftKey !== thread?.draftKey || card.enabled !== false
      : !disabled.includes(card._id) && !card.mergedCardIds?.some((id) => disabled.includes(id)),
  }));
}
