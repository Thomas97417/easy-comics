import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { maxStoryGuideLength } from "../../agent/cards";
import { legacyCards, seriesCards, type CardSeries } from "./card-series";
import { comicText } from "../comics/shared";

// Les notes de travail ne font jamais partie des documents du catalogue.
export function findNotes(ctx: QueryCtx, seriesId: Id<"series">) {
  return ctx.db.query("seriesNotes").withIndex("by_series", (q) => q.eq("seriesId", seriesId)).unique();
}

// Combine distinct texts verbatim. Existing notes and chapter guides are
// folded into one private document on the first explicit edit.
export async function mergedGuide(ctx: QueryCtx, series: CardSeries, cards: Doc<"agentCards">[]) {
  const notes = await findNotes(ctx, series._id);
  const originals = cards.filter((card) => card.kind === "story");
  const parts = [notes?.text, ...originals.map((card) => card.description)].filter(Boolean);
  return {
    notes, originals, text: [...new Set(parts)].join("\n\n"),
    mergedCardIds: [...(notes?.mergedCardIds ?? []), ...originals.map((card) => card._id)],
  };
}

export async function seriesGuide(
  ctx: QueryCtx, series: CardSeries, pending?: Awaited<ReturnType<typeof legacyCards>>,
) {
  const cards = await seriesCards(ctx, series, pending ?? await legacyCards(ctx, series.ownerId, true), true);
  return mergedGuide(ctx, series, cards);
}

export async function saveGuide(
  ctx: MutationCtx, series: CardSeries, guide: Awaited<ReturnType<typeof mergedGuide>>,
  value: string, expected?: string,
) {
  if (expected !== undefined && expected !== guide.text)
    throw new ConvexError("La fiche Histoire et univers a changé. Rouvrez-la avant de la modifier.");
  const text = comicText(value, Math.max(maxStoryGuideLength, guide.text.length), "Le texte");
  const { notes, originals, mergedCardIds } = guide;
  if (text) {
    const data = { text, mergedCardIds: mergedCardIds.length ? mergedCardIds : undefined };
    if (notes) await ctx.db.patch(notes._id, data);
    else await ctx.db.insert("seriesNotes", { seriesId: series._id, ownerId: series.ownerId, ...data });
  } else if (notes) await ctx.db.delete(notes._id);
  for (const card of originals) await ctx.db.delete(card._id);
}
