import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { maxComicFileSize, maxPublicationPageSize } from "@my-better-t-app/backend/comic-file";
import { ComicRequestError } from "./errors";
import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { request, uploadFiles, type UploadProgress } from "./transfer";
import type { FunctionReturnType } from "convex/server";
import { coverPage } from "./webtoon";
import type { Comic } from "./model";
import { decodeComicFile, encodeComicArchive } from "./project-file";
import { localProject } from "./local-project";

export type SavedProject = NonNullable<FunctionReturnType<typeof api.comicProjects.getMine>>;
export type OwnedSeries = FunctionReturnType<typeof api.comicSeries.listMine>["page"][number];

export { ComicRequestError, comicActionMessage } from "./errors";

export { request } from "./transfer";

export async function saveComicDraft(comic: Comic, draftKey: string, revision: number, backup = false): Promise<SavedProject> {
  const { file, manifestSize } = encodeComicArchive(comic);
  const uploads = await uploadFiles("draft", [file], draftKey);
  const response = await request("/comics/draft", {
    draftKey, revision: String(revision), ...(backup && { backup: "1" }), upload: uploads[0], manifestSize: String(manifestSize),
  }, { method: "POST" });
  return response.json();
}

export async function loadComicDraft(project: SavedProject, signal?: AbortSignal, { skipLocal = false } = {}) {
  if (!skipLocal) {
    const { draft } = await localProject(project, "saved", signal);
    if (draft) return draft.comic;
  }
  const response = await request("/comics/draft", {
    projectId: project._id, revision: String(project.revision),
  }, { signal });
  // Les métadonnées peuvent changer sans réécriture de l’archive.
  return { ...await decodeComicFile(await response.blob()), title: project.title, targetSeries: project.targetSeries };
}

export type PublicationOptions = {
  chapterTitle: string; description: string; notify?: boolean; publishAt?: number; season?: number;
  seriesId?: Id<"series">; seriesTitle?: string; tags?: SeriesTag[];
};
export type PublicationProgress =
  | UploadProgress
  | { phase: "preparing"; completed: number; total: number }
  | { phase: "cover" | "finalizing" };
export type PublicationResult = { publicationId: Id<"publications"> } | { scheduledAt: number };

export async function publishSavedComic(
  project: SavedProject, options: PublicationOptions, onProgress: (progress: PublicationProgress) => void, signal?: AbortSignal,
): Promise<PublicationResult> {
  const comic = await loadComicDraft(project, signal);
  const { pageImage, episodeImages } = await import("./export");
  const form = new FormData();
  form.set("chapterTitle", options.chapterTitle);
  form.set("description", options.description);
  if (!comic.webtoon) {
    form.set("readingDirection", comic.readingDirection ?? "ltr");
    form.set("firstPageAlone", comic.firstPageAlone ? "1" : "0");
  }
  if (project.publicationId) {
    form.set("baseVersion", String(project.publicationVersion ?? 1));
    if (project.publicationIsPrivate) form.set("republish", "1");
    if (options.notify) form.set("notify", "1");
  }
  if (options.season !== undefined) form.set("season", String(options.season));
  if (options.publishAt !== undefined) form.set("publishAt", String(options.publishAt));
  if (options.seriesId) form.set("seriesId", options.seriesId);
  if (options.seriesTitle !== undefined) form.set("seriesTitle", options.seriesTitle);
  for (const tag of options.tags ?? []) form.append("tag", tag);
  let size = 0;
  const images: Blob[] = [];
  function append(image: Blob) {
    size += image.size;
    if (image.size > maxPublicationPageSize || size > maxComicFileSize) {
      throw new ComicRequestError("La publication dépasse 80 Mio au total ou 5 Mio par image.", 413);
    }
    images.push(image);
  }
  for (const [index, page] of comic.pages.entries()) {
    signal?.throwIfAborted();
    if (comic.webtoon) {
      for await (const image of episodeImages(page)) {
        signal?.throwIfAborted();
        append(image);
      }
    } else {
      append(await pageImage(page, "image/jpeg", { maxSide: 2400, quality: 0.92 }));
    }
    onProgress({ phase: "preparing", completed: index + 1, total: comic.pages.length });
  }
  signal?.throwIfAborted();
  if (comic.webtoon) {
    onProgress({ phase: "cover" });
    append(await pageImage(coverPage(comic), "image/jpeg", { maxSide: 1200, quality: 0.92 }));
  }
  const uploads = await uploadFiles("publication", images, project.draftKey, { signal, onProgress });
  for (const id of uploads) form.append("upload", id);
  onProgress({ phase: "finalizing" });
  const response = await request("/comics/publication", {
    projectId: project._id, revision: String(project.revision),
  }, { method: "POST", body: form, signal }, waiting => onProgress({ phase: waiting ? "waiting" : "finalizing" }));
  return response.json();
}
