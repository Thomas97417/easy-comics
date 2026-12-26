import { organizePages } from "../files/organize";
import { webtoonWidth } from "../../comic-file";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { recordCreations } from "../comicCreations";
import { syncSeriesCatalog } from "./seriesCatalog";
import { coverSource, normalizeSearchText } from "./shared";
import { releaseThumbnails, sameCover, scheduleThumbnail } from "./thumbnails";
import { indexPublication } from "./views";
import { archiveLegacy } from "./versions";
import { chapterSuppliesCover, setChapterPublished, syncCreatorSearch } from "./visibility";

type Project = Doc<"comicProjects">;
export type ChapterRender = Pick<Doc<"publications">, "title" | "description" | "pages" | "cover" | "readingDirection" | "firstPageAlone"> & {
  draftTitle?: string;
};

export function chapterContent(project: Project, render: ChapterRender) {
  return {
    title: render.title, description: render.description, searchText: normalizeSearchText(render.title),
    pages: render.pages, cover: render.cover,
    ...(!project.webtoon && render.readingDirection && { readingDirection: render.readingDirection }),
    ...(!project.webtoon && render.firstPageAlone !== undefined && { firstPageAlone: render.firstPageAlone }),
    pageInfo: project.slices?.map((height, index) => ({
      width: webtoonWidth, height, alt: `${render.title}, partie ${index + 1}`,
    })),
  };
}

export async function recordVersion(
  ctx: MutationCtx, project: Project, publicationId: Id<"publications">, render: ChapterRender,
) {
  const number = project.publicationId ? (project.publicationVersion ?? 1) + 1 : 1;
  await organizePages(ctx, publicationId, render);
  const scheduled = project.scheduled;
  const revision = scheduled?.revision ?? project.revision;
  const original = scheduled?.original ?? (revision === project.revision ? project.original : undefined);
  const at = Date.now();
  await ctx.db.insert("comicVersions", {
    projectId: project._id, number, at, original, title: render.title, draftTitle: render.draftTitle,
    pageCount: scheduled?.pageCount ?? (original ? project.pageCount : render.pages.length),
    pages: render.pages, cover: render.cover, description: render.description, slices: project.slices, targetSeries: project.targetSeries,
  });
  await ctx.db.patch(project._id, {
    publicationId, publicationVersion: number, publishedRevision: revision, draftDescription: undefined, scheduled: undefined, publicationIsPrivate: undefined,
  });
  return at;
}

export async function updateChapter(
  ctx: MutationCtx, project: Project, publicationId: Id<"publications">, render: ChapterRender, notify?: boolean,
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
  const previous = coverSource(chapter);
  const keep = await sameCover(ctx, previous, cover);
  const thumbnails = {
    cardThumbnail: keep ? chapter.cardThumbnail : undefined,
    searchThumbnail: keep ? chapter.searchThumbnail : undefined,
  };
  const detached: (Doc<"publications"> | Doc<"series">)[] = keep ? [] : [chapter];
  await ctx.db.patch(publicationId, { ...chapterContent(project, render), ...thumbnails });
  // Ne pas écraser une illustration choisie spécifiquement pour la série.
  if (series && chapterSuppliesCover(series, chapter)) {
    const keepSeries = series.cover === cover || (series.cover === previous && keep);
    if (!keepSeries) detached.push(series);
    await ctx.db.patch(series._id, {
      cover, coverIsPrivate: undefined,
      cardThumbnail: (keepSeries && series.cardThumbnail) || thumbnails.cardThumbnail,
      searchThumbnail: (keepSeries && series.searchThumbnail) || thumbnails.searchThumbnail,
    });
  }
  await releaseThumbnails(ctx, detached);
  if (series) {
    const indexed = !chapter.isPrivate && await indexPublication(ctx, chapter);
    const delta = render.pages.length - chapter.pages.length;
    if (delta && !series.webtoon) {
      const current = await ctx.db.get(series._id);
      await ctx.db.patch(series._id, { publicPageCount: (current?.publicPageCount ?? 0) + delta });
    }
    if (indexed || chapter.isPrivate || (delta && !series.webtoon)) await syncSeriesCatalog(ctx, series._id);
  }
  await syncCreatorSearch(ctx, chapter.creatorId);
  if (!thumbnails.cardThumbnail || !thumbnails.searchThumbnail) await scheduleThumbnail(ctx, publicationId, cover);
  const updatedAt = await recordVersion(ctx, project, publicationId, render);
  if (notify) {
    for (const source of ["creator", "series"] as const) {
      await ctx.scheduler.runAfter(0, internal.comicNotifications.deliver, { publicationId, updatedAt, source, cursor: null });
    }
  }
  return { publicationId, usedUpload: true };
}
