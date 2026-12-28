import { ConvexError } from "convex/values";
import { boardFingerprint } from "../../agent/story-edits";
import type { SeriesProposal } from "../../agent/story-series";
import { plotSchema } from "../../story-plan";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { createSeries } from "../comicSeries";
import { chapterSeries, findProjectByDraft } from "../comics/shared";
import { beforeDraftChange } from "../comics/versions";
import { rateLimiter } from "../rateLimits";
import { shareDraftCards } from "./cardSeries";

type Turn = Doc<"agentTurns">;
type Group = NonNullable<Turn["storyProposals"]>[number];

// Le titre et les projets viennent de la proposition enregistrée. La confirmation
// ne peut ni substituer des projets ni promouvoir les brouillons en publications.
export async function approveSeries(ctx: MutationCtx, turn: Turn, group: Group, input: { title: string; plan: string }) {
  const { ownerId, draftKey, workspace, storyProposals } = turn;
  const proposal = JSON.parse(group.data) as SeriesProposal;
  if (workspace?.seriesId || group.outcome === "dismissed" || proposal.scope !== "collection" ||
      proposal.title !== input.title || !proposal.members.some(m => m.draftKey === draftKey && m.number === proposal.source))
    throw new ConvexError("Vérifiez la proposition de série.");
  if (group.outcome === "applied") {
    const existing = proposal.createdId && await chapterSeries(ctx, proposal.createdId, ownerId);
    if (!existing) throw new ConvexError("Cette série n’est plus disponible.");
    return existing._id;
  }
  if (storyProposals?.some(p => p.scope !== "collection" && !p.outcome))
    throw new ConvexError("Traitez les autres propositions de cette réponse avant de créer la série.");
  if (new TextEncoder().encode(input.plan).length > 500_000) throw new ConvexError("Trame trop volumineuse.");
  let data;
  try { data = plotSchema.parse(JSON.parse(input.plan)); }
  catch { throw new ConvexError("Trame de série illisible."); }
  const edited = storyProposals?.find(p => p.scope === "series" && p.outcome === "applied");
  const expected = edited ? JSON.parse(edited.data).result : proposal.base;
  if (data.beats.some(b => b.pageId !== undefined) || await boardFingerprint(data) !== expected)
    throw new ConvexError("La trame de série a changé. Demandez une nouvelle proposition.");
  await rateLimiter.limit(ctx, "agentEdit", { key: ownerId, throws: true });
  const sourceDraft = proposal.members[0].draftKey;
  const previous = await ctx.db.query("seriesPlots").withIndex("by_owner_and_source", q =>
    q.eq("ownerId", ownerId).eq("sourceDraft", sourceDraft)).first();
  if (previous) throw new ConvexError("Une série a déjà été créée pour ces brouillons.");
  const projects: Doc<"comicProjects">[] = [];
  for (const member of proposal.members) {
    const project = await findProjectByDraft(ctx, ownerId, member.draftKey);
    if (member.projectId !== project?._id || (project && (project.folder || project.publicationId || project.scheduled ||
      project.targetSeries || !!project.webtoon !== proposal.webtoon || project.revision !== member.revision ||
      project.title !== member.title))) throw new ConvexError(`Le chapitre ${member.number} a changé. Vérifiez le projet.`);
    if (project) projects.push(project);
  }

  const { _id: seriesId } = await createSeries(ctx, {
    title: proposal.title, description: "", webtoon: proposal.webtoon || undefined,
  });
  const draftNumbers = proposal.members.map(({ number, draftKey }) => ({ number, draftKey }));
  await ctx.db.insert("seriesPlots", { seriesId, ownerId, sourceDraft, draftNumbers, revision: 1, data: JSON.stringify(data) });
  for (const project of projects) {
    await beforeDraftChange(ctx, project, true);
    await ctx.db.patch(project._id, {
      targetSeries: seriesId, revision: project.revision + 1,
      archiveRevision: project.archiveRevision ?? project.revision, updatedAt: Date.now(),
    });
  }
  for (const { draftKey } of proposal.members) await shareDraftCards(ctx, { ownerId, draftKey }, seriesId);
  await ctx.db.patch(turn._id, {
    storyProposals: storyProposals?.map(p => p.scope === "collection" ?
      { ...p, data: JSON.stringify({ ...proposal, createdId: seriesId }), outcome: "applied" as const } : p),
  });
  return seriesId;
}
