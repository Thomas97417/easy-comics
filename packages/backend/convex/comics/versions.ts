import { deleteFile, fileUrl } from "../files/storage";
import type { FileId } from "../files/model";
import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internalQuery, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { requireComicUser } from "./shared";

type Project = Doc<"comicProjects">;
type Version = Omit<Doc<"comicVersions">, "_id" | "_creationTime">;

// Avant le versionnement, seule une première sauvegarde intacte peut être
// rattachée sans ambiguïté au rendu. Ne jamais substituer le dernier brouillon.
async function legacyVersion(ctx: QueryCtx, project: Project): Promise<Version | null> {
  if (!project.publicationId || project.publicationVersion) return null;
  const chapter = await ctx.db.get(project.publicationId);
  if (!chapter) return null;
  const source = project.revision === 1;
  return {
    projectId: project._id, title: chapter.title, at: chapter._creationTime, number: 1,
    pages: chapter.pages, cover: chapter.cover, description: chapter.description,
    original: source ? project.original : undefined, slices: source ? project.slices : undefined, targetSeries: project.targetSeries,
    pageCount: source ? project.pageCount : chapter.pages.length,
  };
}

export async function archiveLegacy(ctx: MutationCtx, project: Project) {
  const snapshot = await legacyVersion(ctx, project);
  if (!snapshot) return;
  await ctx.db.insert("comicVersions", snapshot);
  await ctx.db.patch(project._id, { publicationVersion: 1, publishedRevision: snapshot.original ? 1 : undefined });
}

export async function releaseOriginal(ctx: MutationCtx, original: FileId) {
  const retained = await ctx.db.query("comicVersions").withIndex("by_original", q => q.eq("original", original)).first();
  if (!retained) await deleteFile(ctx, original);
}

export async function backupDraft(ctx: MutationCtx, project: Project) {
  const { _id: projectId, original, title, pageCount } = project;
  // Plusieurs titres peuvent désigner la même archive après un renommage.
  const previous = await ctx.db.query("comicVersions").withIndex("by_original", q => q.eq("original", original))
    .filter(q => q.and(q.eq(q.field("projectId"), projectId), q.or(
      q.eq(q.field("draftTitle"), title),
      q.and(q.eq(q.field("draftTitle"), undefined), q.eq(q.field("title"), title)),
    ))).first();
  if (!previous) await ctx.db.insert("comicVersions", {
    projectId, at: Date.now(), original, title, pageCount, slices: project.slices,
    targetSeries: project.targetSeries, description: project.draftDescription,
  });
}

export async function beforeDraftChange(ctx: MutationCtx, project: Project, backup: boolean) {
  await archiveLegacy(ctx, project);
  if (backup) await backupDraft(ctx, project);
  const { scheduled, original, pageCount } = project;
  if (scheduled?.revision === project.revision && !scheduled.original) {
    await ctx.db.patch(project._id, { scheduled: { ...scheduled, original, pageCount } });
  }
}

// Une restauration réutilise la source privée. La publication et la programmation
// sont indépendantes de cette nouvelle révision du brouillon.
export async function restoreVersion(ctx: MutationCtx, project: Project, versionId: string) {
  const snapshot = await version(ctx, project, versionId);
  if (!snapshot?.original || !await ctx.db.get(snapshot.original)) {
    throw new ConvexError("Cette version ne possède plus de source modifiable.");
  }
  const sameArchive = snapshot.original === project.original;
  const title = snapshot.draftTitle ?? snapshot.title;
  if (sameArchive && title === project.title) return project;
  await beforeDraftChange(ctx, project, true);
  if (!sameArchive && project.thumbnail) await deleteFile(ctx, project.thumbnail);
  const revision = project.revision + 1;
  const live = snapshot.number !== undefined && snapshot.number === (project.publicationVersion ?? 1);
  const updates = {
    original: snapshot.original, title, pageCount: snapshot.pageCount,
    slices: snapshot.slices, targetSeries: snapshot.targetSeries, draftDescription: snapshot.description,
    revision, updatedAt: Date.now(), thumbnail: sameArchive ? project.thumbnail : undefined,
    archiveRevision: sameArchive ? project.archiveRevision ?? project.revision : undefined,
    ...(live && { publishedRevision: revision }),
  };
  await ctx.db.patch(project._id, updates);
  return { ...project, ...updates };
}

const projectArg = { projectId: v.id("comicProjects") };
const versionArg = { ...projectArg, versionId: v.string() };

async function owned(ctx: QueryCtx, projectId: Id<"comicProjects">, ownerId: string) {
  const project = await ctx.db.get(projectId);
  if (!project || project.ownerId !== ownerId) throw new ConvexError("Projet introuvable.");
  return project;
}

async function version(ctx: QueryCtx, project: Project, versionId: string) {
  if (versionId === "legacy") {
    if (!project.publicationVersion) return legacyVersion(ctx, project);
    // L’enregistrement juste avant la restauration a pu archiver la v1.
    const first = await ctx.db.query("comicVersions")
      .withIndex("by_project", q => q.eq("projectId", project._id)).order("asc").first();
    return first?.number === 1 ? first : null;
  }
  const id = ctx.db.normalizeId("comicVersions", versionId);
  const snapshot = id && await ctx.db.get(id);
  return snapshot?.projectId === project._id ? snapshot : null;
}

function summary(id: string, snapshot: Version, project: Project) {
  const { title, at, number, pageCount, description } = snapshot;
  const editable = !!snapshot.original;
  return {
    id, title, draftTitle: snapshot.draftTitle, at, number, pageCount, description, editable,
    current: project.original === snapshot.original && project.title === (snapshot.draftTitle ?? title),
    ...(editable && project.original === snapshot.original && { sourceRevision: project.revision }),
    ...(!editable && !snapshot.pages?.length && { unavailable: true }),
  };
}

export const history = query({
  args: { ...projectArg, paginationOpts: paginationOptsValidator },
  handler: async (ctx, { projectId, paginationOpts }) => {
    const user = await requireComicUser(ctx);
    const project = await owned(ctx, projectId, user._id);
    const result = await ctx.db.query("comicVersions")
      .withIndex("by_project", q => q.eq("projectId", projectId)).order("desc").paginate(paginationOpts);
    const page = result.page.map(item => summary(item._id, item, project));
    const legacy = result.isDone && await legacyVersion(ctx, project);
    if (legacy) page.push(summary("legacy", legacy, project));
    return { ...result, page };
  },
});

// Les archives contenant les calques passent exclusivement par la route authentifiée.
export const source = internalQuery({
  args: { ...versionArg, ownerId: v.string() },
  handler: async (ctx, { projectId, versionId, ownerId }) => {
    const project = await owned(ctx, projectId, ownerId);
    return (await version(ctx, project, versionId))?.original ?? null;
  },
});

export const images = query({
  args: versionArg,
  handler: async (ctx, { projectId, versionId }) => {
    const user = await requireComicUser(ctx);
    const project = await owned(ctx, projectId, user._id);
    const snapshot = await version(ctx, project, versionId);
    if (!snapshot?.pages) throw new ConvexError("Rendu indisponible.");
    return Promise.all(snapshot.pages.map(id => fileUrl(ctx, id)));
  },
});
