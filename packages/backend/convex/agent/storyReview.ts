import { ConvexError, v } from "convex/values";
import { maxVisualCards } from "../../agent/cards";
import { proposeReferences, referenceEdits, sharedReferences, type StoryProposal } from "../../agent/story-references";
import type { Doc } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { rateLimiter } from "../rateLimits";
import { findThread, identity } from "./access";
import { conversationCards, saveLibraryCard, writableLibrary } from "./cardLibrary";
import { storyArea } from "./tables";
import { approveSeries } from "./storySeries";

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

// Les fiches et les décisions d'une même réponse partagent une transaction.
// Les trames restent dans l'éditeur du projet et son historique.
export const decide = mutation({
  args: { id: v.id("agentTurns"), draftKey: v.string(), scope: v.union(storyArea, v.array(storyArea)), apply: v.boolean(),
    series: v.optional(v.object({
      title: v.string(), plan: v.string(), targetId: v.optional(v.string()), after: v.optional(v.number()),
    })),
    chapterTarget: v.optional(v.object({ key: v.string(), choice: v.string() })) },
  handler: async (ctx, { id, draftKey, scope, apply, chapterTarget, series }) => {
    const { ownerId } = await identity(ctx, draftKey);
    const turn = await ctx.db.get(id);
    if (!turn?.plan || !turn.workspace || turn.ownerId !== ownerId || turn.draftKey !== draftKey)
      throw new ConvexError("Proposition introuvable.");
    const thread = await findThread(ctx, turn);
    if (!thread || thread.archivedAt !== undefined) throw new ConvexError("Restaurez la conversation pour continuer.");
    const scopes = Array.isArray(scope) ? scope : [scope];
    const groups = turn.storyProposals?.filter(p => scopes.includes(p.scope));
    if (!groups?.length || groups.length !== scopes.length || new Set(scopes).size !== scopes.length)
      throw new ConvexError("Proposition introuvable.");
    if (apply && scopes.includes("collection")) {
      if (scope !== "collection" || !series || thread.settings.includeStoryPlan === false)
        throw new ConvexError("Validez séparément la création de la série et ses chapitres.");
      return approveSeries(ctx, turn, groups[0], series);
    }
    // Older clients cannot distinguish a destination from the open chapter.
    const chapter = groups.find(group => group.scope === "chapter");
    let confirmed: string | undefined;
    if (apply && chapter) {
      const proposal = JSON.parse(chapter.data);
      if (proposal.destination?.draftKey !== chapterTarget?.key || (chapterTarget &&
          (!chapterTarget.choice || chapterTarget.choice.length > 128 ||
          (proposal.destination.confirmed && proposal.destination.confirmed !== chapterTarget.choice))))
        throw new ConvexError("Vérifiez le chapitre cible avant de valider la proposition.");
      if (chapterTarget) {
        proposal.destination.confirmed = chapterTarget.choice;
        confirmed = JSON.stringify(proposal);
      }
    }
    const outcome = apply ? "applied" : "dismissed";
    if (groups.every(group => group.outcome === outcome)) return;
    if (groups.some(group => group.outcome)) throw new ConvexError("Cette proposition a déjà été traitée.");
    if (apply && scopes.some(area => area !== "references") && thread.settings.includeStoryPlan === false)
      throw new ConvexError("Réactivez la trame dans Références.");
    await rateLimiter.limit(ctx, "agentEdit", { key: ownerId, throws: true });
    const references = groups.find(group => group.scope === "references");
    if (apply && references) await applyReferences(ctx, turn, thread, references.data);
    await ctx.db.patch(id, { storyProposals: turn.storyProposals?.map(p => scopes.includes(p.scope)
      ? { ...p, outcome, data: p.scope === "chapter" && confirmed ? confirmed : p.data } : p) });
  },
});
