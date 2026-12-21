import { type FileId } from "../files/model";
import { organizePages } from "../files/organize";
import { webtoonWidth } from "../../comic-file";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { recordCreations } from "../comicCreations";
import { syncSeriesCatalog } from "./seriesCatalog";
import { normalizeSearchText } from "./shared";
import { scheduleThumbnail } from "./thumbnails";
import { archiveLegacy } from "./versions";
import { setChapterPublished, syncCreatorSearch } from "./visibility";

type Project = Doc<"comicProjects">;
type Render = { description: string; pages: FileId[]; cover?: FileId };

export function chapterContent(project: Project, render: Render) {
  return {
    title: project.title, description: render.description, searchText: normalizeSearchText(project.title),
    pages: render.pages, cover: render.cover,
    pageInfo: project.slices?.map((height, index) => ({
      width: webtoonWidth, height, alt: `${project.title}, partie ${index + 1}`,
    })),
  };
}

export async function recordVersion(
  ctx: MutationCtx, project: Project, publicationId: Id<"publications">, render: Render,
) {
  const number = project.publicationId ? (project.publicationVersion ?? 1) + 1 : 1;
  await organizePages(ctx, publicationId, render);
  const scheduled = project.scheduled;
  const revision = scheduled?.revision ?? project.revision;
  const original = scheduled?.original ?? (revision === project.revision ? project.original : undefined);
  const at = Date.now();
  await ctx.db.insert("comicVersions", {
    projectId: project._id, number, at, original, title: project.title,
    pageCount: scheduled?.pageCount ?? (original ? project.pageCount : render.pages.length),
    pages: render.pages, description: render.description, slices: project.slices, targetSeries: project.targetSeries,
  });
  await ctx.db.patch(project._id, {
    publicationId, publicationVersion: number, publishedRevision: revision, draftDescription: undefined, scheduled: undefined, publicationIsPrivate: undefined,
  });
  return at;
}

export async function updateChapter(
  ctx: MutationCtx, project: Project, publicationId: Id<"publications">, render: Render, notify?: boolean,
) {
  const chapter = await ctx.db.get(publicationId);
  if (!chapter || chapter.webtoon !== project.webtoon) return { error: "Chapitre introuvable.", status: 404 };
  await archiveLegacy(ctx, project);
  const cover = render.cover ?? render.pages[0];
  const series = chapter.seriesId && await ctx.db.get(chapter.seriesId);
  if (chapter.isPrivate) {
    await setChapterPublished(ctx, chapter, true);
    await recordCreations(ctx, project.ownerId, project.counted ? 1 : 0);
  }
  const resetThumbnails = { cardThumbnail: undefined, searchThumbnail: undefined };
  await ctx.db.patch(publicationId, { ...chapterContent(project, render), ...resetThumbnails });
  // Ne pas écraser une illustration choisie spécifiquement pour la série.
  if (series?.cover && (series.cover === chapter.cover || chapter.pages.includes(series.cover))) {
    await ctx.db.patch(series._id, { cover, ...resetThumbnails, coverIsPrivate: undefined });
  }
  if (series && chapter.isPrivate) await syncSeriesCatalog(ctx, series._id);
  await syncCreatorSearch(ctx, chapter.creatorId);
  await scheduleThumbnail(ctx, publicationId, cover);
  const updatedAt = await recordVersion(ctx, project, publicationId, render);
  if (notify) {
    for (const source of ["creator", "series"] as const) {
      await ctx.scheduler.runAfter(0, internal.comicNotifications.deliver, { publicationId, updatedAt, source, cursor: null });
    }
  }
  return { publicationId, usedUpload: true };
}
