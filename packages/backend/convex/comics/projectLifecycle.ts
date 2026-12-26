import { ConvexError } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { shareSavedCards } from "../agent/cardSeries";
import { recordCreations } from "../comicCreations";
import { deleteFile } from "../files/storage";
import { rateLimiter } from "../rateLimits";
import { clearRelease } from "./publishing";
import { syncSeriesCatalog } from "./seriesCatalog";
import { requireComicUser } from "./shared";
import { chapterSuppliesCover, publicChapterCount, setChapterPublished } from "./visibility";
import { replaceCover } from "./covers";
import { releaseThumbnails } from "./thumbnails";
import { getViewCounter } from "./views";

type Project = Doc<"comicProjects">;
type Chapter = Doc<"publications">;

async function cancelSchedule(ctx: MutationCtx, project: Project) {
  if (!project.scheduled) return;
  await ctx.scheduler.cancel(project.scheduled.job);
  await clearRelease(ctx, project);
}

async function hide(ctx: MutationCtx, chapter: Chapter) {
  if (!chapter.isPrivate) await setChapterPublished(ctx, chapter, false);
  if (chapter.seriesId) await syncSeriesCatalog(ctx, chapter.seriesId);
}

export async function eraseChapter(ctx: MutationCtx, chapter: Chapter) {
  await hide(ctx, chapter);
  const publicationId = chapter._id;
  const views = await getViewCounter(ctx, publicationId);
  if (views) await ctx.db.delete(views._id);
  await ctx.db.delete(publicationId);
  const series = chapter.seriesId && await ctx.db.get(chapter.seriesId);
  if (series) {
    if (chapterSuppliesCover(series, chapter)) await replaceCover(ctx, series);
    // Ne jamais décaler les numéros des chapitres encore en ligne.
    const last = await ctx.db.query("publications").withIndex("by_series_and_chapter", q =>
      q.eq("seriesId", series._id)).order("desc").first();
    const chapterCount = last?.chapter ?? 0;
    await ctx.db.patch(series._id, { chapterCount, privateChapterCount: Math.max(0, chapterCount - publicChapterCount(series)) || undefined });
    const total = views && await getViewCounter(ctx, series._id);
    if (total && views) await ctx.db.patch(total._id, { count: Math.max(0, total.count - views.count) });
    await syncSeriesCatalog(ctx, series._id);
  }
  await releaseThumbnails(ctx, [chapter]);
  for (const id of new Set([...chapter.pages, chapter.cover])) if (id) await deleteFile(ctx, id);
  await ctx.scheduler.runAfter(0, internal.comicProjects.eraseChapterData, { publicationId });
}

export async function purgeProject(ctx: MutationCtx, project: Project, keepChapter: boolean) {
  await cancelSchedule(ctx, project);
  const chapter = project.publicationId && await ctx.db.get(project.publicationId);
  if (chapter && !keepChapter) await eraseChapter(ctx, chapter);
  await ctx.db.delete(project._id);
  if (project.counted) {
    const counts = await ctx.db.query("comicCreationCounts").withIndex("by_owner", q => q.eq("ownerId", project.ownerId)).unique();
    if (counts) await ctx.db.patch(counts._id, {
      projects: Math.max(0, counts.projects - 1),
      published: Math.max(0, counts.published - Number(!!chapter && !chapter.isPrivate)),
    });
  }
  const keep = keepChapter ? chapter : undefined;
  if (!keep?.pages.includes(project.original) && keep?.cover !== project.original) await deleteFile(ctx, project.original);
  if (project.thumbnail) await deleteFile(ctx, project.thumbnail);
  await ctx.scheduler.runAfter(0, internal.comicProjects.eraseHistory, { projectId: project._id, keep: keep?._id });
}

type Move = {
  operation: "archive" | "trash" | "restore" | "purge";
  projectId: Id<"comicProjects">; revision: number; version?: number; scheduledAt?: number;
};

export async function moveProject(ctx: MutationCtx, { operation, projectId, revision, version, scheduledAt }: Move) {
  const user = await requireComicUser(ctx);
  const project = await ctx.db.get(projectId);
  if (!project || project.ownerId !== user._id) throw new ConvexError("Projet introuvable.");
  const currentVersion = project.publicationId ? project.publicationVersion ?? 1 : undefined;
  if (revision !== project.revision || version !== currentVersion || scheduledAt !== project.scheduled?.at) {
    throw new ConvexError("Le projet a changé. Vérifiez son état avant de continuer.");
  }
  await rateLimiter.limit(ctx, "creatorEdit", { key: user._id, throws: true });
  if (operation === "purge") {
    if (project.folder !== "trash") throw new ConvexError("Placez d’abord ce projet dans la corbeille.");
    // Les fiches de série restent disponibles pour les autres chapitres.
    await shareSavedCards(ctx, project);
    await ctx.scheduler.runAfter(0, internal.comicProjects.eraseDraftData, {
      ownerId: project.ownerId, draftKey: project.draftKey, cursor: null,
    });
    return purgeProject(ctx, project, false);
  }
  if (operation === "restore" && !project.folder) throw new ConvexError("Ce projet est déjà actif.");
  if (operation === "trash" && project.folder === "trash") throw new ConvexError("Ce projet est déjà dans la corbeille.");
  if (operation === "archive" && (project.folder || project.scheduled)) {
    throw new ConvexError("Seul un projet actif sans programmation peut être archivé.");
  }
  if (operation === "trash") {
    await cancelSchedule(ctx, project);
    const chapter = project.publicationId && await ctx.db.get(project.publicationId);
    if (chapter && !chapter.isPrivate) {
      await hide(ctx, chapter);
      await ctx.db.patch(projectId, { publicationIsPrivate: true });
      await recordCreations(ctx, user._id, project.counted ? -1 : 0);
    }
  }
  await ctx.db.patch(projectId, { folder: operation === "restore" ? undefined : operation, updatedAt: Date.now() });
}
