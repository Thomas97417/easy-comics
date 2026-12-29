import { ConvexError } from "convex/values";
import { storyGuideName, maxStoryGuideLength, maxVisualCards } from "../../agent/cards";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { cardSeries, draftCards, legacyCards, seriesCards } from "./cardSeries";
import { mergedGuide, saveGuide } from "./seriesGuide";
import { owned } from "./access";
import { comicText } from "../comics/shared";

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

type CardInput = Pick<Card, "kind" | "name" | "description" | "image"> & { id?: Card["_id"]; previousText?: string };

export async function saveLibraryCard(
  ctx: MutationCtx, scope: Scope, library: Awaited<ReturnType<typeof writableLibrary>>,
  { id, name, description, kind, image, previousText }: CardInput,
) {
  const { draftKey } = scope;
  const story = kind === "story";
  if (story && image) throw new ConvexError("La fiche Histoire et univers accepte uniquement du texte.");
  const { cards, series, guide } = library;
  const current = cards.find((item) => item._id === id);
  if (id) {
    if (!current) throw new ConvexError("Référence introuvable.");
    if ((current.kind === "story") !== story) throw new ConvexError("Type de fiche incompatible.");
  } else if (story) {
    if (cards.some((item) => item.kind === "story"))
      throw new ConvexError("La fiche Histoire et univers existe déjà.");
  } else if (cards.filter((item) => item.kind !== "story").length >= maxVisualCards) {
    throw new ConvexError("Limite de huit fiches de personnages et de styles.");
  }
  if (story && series) {
    if (!description.trim()) throw new ConvexError("Renseignez le texte de la fiche.");
    return saveGuide(ctx, series, guide, description, previousText);
  }
  const keepImage = image && current?.image === image;
  if (image && !keepImage) await owned(ctx, scope, image);
  const data = {
    ownerId: scope.ownerId, seriesId: series?._id ?? null,
    draftKey: current && (!image || keepImage) ? current.draftKey : draftKey,
    kind,
    name: story ? storyGuideName : comicText(name, 80, "Le nom", true),
    description: story ? comicText(description, maxStoryGuideLength, "Le texte", true)
      : comicText(description, 1500, "La description"),
    image,
  };
  if (!id) await ctx.db.insert("agentCards", data);
  else {
    const cardId = ctx.db.normalizeId("agentCards", id);
    if (!cardId) throw new ConvexError("Référence introuvable.");
    await ctx.db.patch(cardId, data);
  }
}
