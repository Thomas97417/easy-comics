import { ConvexError, v } from "convex/values";
import { maxVisualCards } from "../../agent/cards";
import { proposeReferences, referenceEdits, sharedReferences, type StoryProposal } from "../../agent/story-references";
import type { Doc } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { rateLimiter } from "../rateLimits";
import { findThread, identity } from "./access";
import { conversationCards, saveLibraryCard, writableLibrary } from "./cardLibrary";
import { storyArea } from "./tables";

type Turn = Doc<"agentTurns">;

export function publicProposals(turn: Turn) {
  if (!turn.plan || !turn.storyProposals?.length) return;
  return turn.storyProposals.map(({ data, outcome }) => ({
    proposal: JSON.parse(data) as StoryProposal, outcome, seriesId: turn.workspace?.seriesId,
  }));
}

async function applyReferences(ctx: MutationCtx, turn: Turn, thread: Doc<"agentThreads">, data: string) {
  const { ownerId, draftKey, workspace } = turn;
  const scope = { ownerId, draftKey };
  const library = await writableLibrary(ctx, scope, workspace?.seriesId);
  if (library.series?._id !== workspace?.seriesId)
    throw new ConvexError("La série du projet a changé.");
  const originals = sharedReferences(turn);
  const current = conversationCards(library.cards, thread);
  const { cards } = referenceEdits.parse({ cards: JSON.parse(data).cards });
  const edits = proposeReferences(turn, cards).cards;
  const added = edits.filter(c => !c.number && c.kind !== "story").length;
  if (added && current.filter(c => c.kind !== "story").length + added > maxVisualCards)
    throw new ConvexError("Limite de huit fiches de personnages et de styles.");

  // Numbers point into this turn, never today's ordering or an ID supplied by the model.
  for (const { number, kind, name, description } of edits) {
    const index = number - 1;
    const id = workspace?.cardIds[index];
    const card = current.find(c => c._id === id);
    const original = originals[index];
    if (number && (!original || !card?.enabled || card.kind !== kind || card.name !== original.name ||
        card.description !== original.description || card.image !== turn.cards[index]?.image))
      throw new ConvexError("Une fiche a changé ou a été désactivée. Demandez une nouvelle proposition.");
    if (current.some(c => c._id !== id && c.kind === kind && (kind === "story" || c.name.toLowerCase() === name.toLowerCase())))
      throw new ConvexError("Cette fiche existe déjà. Vérifiez les références actives.");
    await saveLibraryCard(ctx, scope, library, { id, kind, name, description, image: card?.image, previousText: original?.description });
  }
}

// Les fiches sont enregistrées ici dans la même transaction que leur validation.
// Les deux cartes appartiennent à l'éditeur qui confirme l'application au brouillon.
export const decide = mutation({
  args: { id: v.id("agentTurns"), draftKey: v.string(), scope: storyArea, apply: v.boolean() },
  handler: async (ctx, { id, draftKey, scope, apply }) => {
    const { ownerId } = await identity(ctx, draftKey);
    const turn = await ctx.db.get(id);
    if (!turn?.plan || !turn.workspace || turn.ownerId !== ownerId || turn.draftKey !== draftKey)
      throw new ConvexError("Proposition introuvable.");
    const thread = await findThread(ctx, turn);
    if (!thread || thread.archivedAt !== undefined) throw new ConvexError("Restaurez la conversation pour continuer.");
    const group = turn.storyProposals?.find(p => p.scope === scope);
    if (!group) throw new ConvexError("Proposition introuvable.");
    const outcome = apply ? "applied" : "dismissed";
    if (group.outcome === outcome) return;
    if (group.outcome) throw new ConvexError("Cette proposition a déjà été traitée.");
    if (apply && scope !== "references" && thread.settings.includeStoryPlan === false)
      throw new ConvexError("Réactivez la trame dans Références.");
    await rateLimiter.limit(ctx, "agentEdit", { key: ownerId, throws: true });
    if (apply && scope === "references") await applyReferences(ctx, turn, thread, group.data);
    await ctx.db.patch(id, { storyProposals: turn.storyProposals?.map(p => p === group ? { ...p, outcome } : p) });
  },
});
