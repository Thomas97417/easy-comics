import { ConvexError, v } from "convex/values";
import { boardFingerprint } from "../../agent/story-edits";
import { seriesRows, seriesShift, type SeriesProposal } from "../../agent/story-series";
import { plotSchema } from "../../story-plan";
import type { Doc } from "../_generated/dataModel";
import { internalQuery, type MutationCtx } from "../_generated/server";
import { createSeries } from "../comicSeries";
import { chapterSeries, findProjectByDraft } from "../comics/shared";
import { beforeDraftChange } from "../comics/versions";
import { rateLimiter } from "../rateLimits";
import { shareDraftCards } from "./cardSeries";
import { inspectSeries, lookupSeries, titleTaken } from "./seriesCatalog";

type Turn = Doc<"agentTurns">;
type Group = NonNullable<Turn["storyProposals"]>[number];
type Confirmation = { title: string; plan: string; targetId?: string; after?: number };

export const lookup = internalQuery({
  args: { id: v.id("agentTurns"), query: v.string(), offset: v.optional(v.number()),
    inspect: v.optional(v.boolean()), reference: v.optional(v.string()) },
  handler: async (ctx, { id, ...input }) => {
    const turn = await ctx.db.get(id);
    if (!turn) throw new ConvexError("Demande introuvable.");
    return lookupSeries(ctx, turn, input);
  },
});

async function destination(ctx: MutationCtx, ownerId: string, proposal: SeriesProposal, input: Confirmation,
  data: string) {
  const { target, members, webtoon, title } = proposal;
  if (!target) {
    if (await titleTaken(ctx, ownerId, webtoon, title))
      throw new ConvexError("Une série de ce nom existe déjà. Demandez à l’agent de la retrouver.");
    const { _id: seriesId } = await createSeries(ctx, { title, description: "", webtoon: webtoon || undefined });
    await ctx.db.insert("seriesPlots", { seriesId, ownerId, revision: 1, data });
    return seriesId;
  }
  const series = await chapterSeries(ctx, target.id, ownerId);
  if (!series || !!series.webtoon !== webtoon || series.title !== title)
    throw new ConvexError("La série sélectionnée a changé ou n’est plus disponible.");
  const current = await inspectSeries(ctx, series, members);
  if (current.revision !== target.revision || current.chapterCount !== target.chapterCount || current.after !== target.after ||
      current.summary !== target.summary || current.overLimit !== target.overLimit)
    throw new ConvexError("La série ou ses chapitres ont changé. Demandez une nouvelle proposition.");
  if (current.conflicts.length || target.conflicts.length)
    throw new ConvexError("Des fiches portent le même nom. Vérifiez les références avant le rattachement.");
  const { after } = input;
  if (after === undefined || !Number.isSafeInteger(after) || after < current.after ||
    members[members.length - 1].number + seriesShift(members, after) > 9999)
    throw new ConvexError("Vérifiez les numéros de chapitre proposés.");
  // Les brouillons présents uniquement sur cet appareil peuvent aussi réserver un numéro.
  proposal.target = { ...target, after };
  proposal.rows = seriesRows(title, webtoon, members, proposal.target);
  return series._id;
}

// Le titre et les projets viennent de la proposition enregistrée. La confirmation
// ne peut ni substituer des projets ni promouvoir les brouillons en publications.
export async function approveSeries(ctx: MutationCtx, turn: Turn, group: Group, input: Confirmation) {
  const { ownerId, draftKey, workspace, storyProposals } = turn;
  const proposal = JSON.parse(group.data) as SeriesProposal;
  if (workspace?.seriesId || group.outcome === "dismissed" || proposal.scope !== "collection" ||
      proposal.target?.id !== input.targetId || (!proposal.target && input.after !== undefined) ||
      proposal.title !== input.title || !proposal.members.some(m => m.draftKey === draftKey && m.number === proposal.source))
    throw new ConvexError("Vérifiez la proposition de série.");
  if (group.outcome === "applied") {
    const id = proposal.target?.id ?? proposal.createdId;
    const existing = id && await chapterSeries(ctx, id, ownerId);
    if (!existing) throw new ConvexError("Cette série n’est plus disponible.");
    return existing._id;
  }
  if (storyProposals?.some(p => p.scope !== "collection" && !p.outcome))
    throw new ConvexError("Traitez les autres propositions de cette réponse avant le rattachement.");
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
    const assigned = await ctx.db.query("seriesDraftNumbers").withIndex("by_draft", q =>
      q.eq("ownerId", ownerId).eq("draftKey", member.draftKey)).first();
    if (assigned) throw new ConvexError(`Le chapitre ${member.number} est déjà rattaché à une série.`);
    const project = await findProjectByDraft(ctx, ownerId, member.draftKey);
    if (member.projectId !== project?._id || (project && (project.folder || project.publicationId || project.scheduled ||
      project.targetSeries || !!project.webtoon !== proposal.webtoon || project.revision !== member.revision ||
      project.title !== member.title))) throw new ConvexError(`Le chapitre ${member.number} a changé. Vérifiez le projet.`);
    if (project) projects.push(project);
  }

  const seriesId = await destination(ctx, ownerId, proposal, input, JSON.stringify(data));
  const shift = seriesShift(proposal.members, proposal.target?.after);
  for (const project of projects) {
    await beforeDraftChange(ctx, project, true);
    await ctx.db.patch(project._id, {
      targetSeries: seriesId, revision: project.revision + 1,
      archiveRevision: project.archiveRevision ?? project.revision, updatedAt: Date.now(),
    });
  }
  for (const { draftKey, number } of proposal.members) {
    await ctx.db.insert("seriesDraftNumbers", { ownerId, seriesId, draftKey, number: number + shift });
    await shareDraftCards(ctx, { ownerId, draftKey }, seriesId);
  }
  if (!proposal.target) proposal.createdId = seriesId;
  await ctx.db.patch(turn._id, {
    storyProposals: storyProposals?.map(p => p.scope === "collection" ?
      { ...p, data: JSON.stringify(proposal), outcome: "applied" as const } : p),
  });
  return seriesId;
}
