import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { maxComicFileSize, maxPublicationPageSize } from "@my-better-t-app/backend/comic-file";
import { ComicRequestError } from "./errors";
import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { env } from "@my-better-t-app/env/web";
import type { FunctionReturnType } from "convex/server";
import { authClient } from "@/lib/auth-client";
import { coverPage } from "./webtoon";
import type { Comic } from "./model";
import { decodeComicFile, encodeComicFile } from "./project-file";

export type SavedProject = NonNullable<FunctionReturnType<typeof api.comicProjects.getMine>>;
export type OwnedSeries = FunctionReturnType<typeof api.comicSeries.listMine>["page"][number];

export { ComicRequestError, comicActionMessage } from "./errors";

export async function request(path: string, params: Record<string, string>, options: RequestInit = {}) {
  const { data } = await authClient.convex.token({ fetchOptions: { throw: false } });
  if (!data?.token) throw new ComicRequestError("Connectez-vous pour continuer.", 401);
  const url = new URL(path, import.meta.env.DEV ? window.location.origin : env.VITE_CONVEX_SITE_URL);
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${data.token}` },
  });
  if (!response.ok) {
    const result = await response.json().catch(() => undefined);
    throw new ComicRequestError(result?.error ?? "Le serveur n’a pas pu traiter ce projet. Réessayez.", response.status);
  }
  return response;
}

export async function saveComicDraft(comic: Comic, draftKey: string, revision: number, backup = false): Promise<SavedProject> {
  const response = await request("/comics/draft", { draftKey, revision: String(revision), ...(backup && { backup: "1" }) }, {
    method: "POST",
    body: encodeComicFile(comic),
  });
  return response.json();
}

export async function loadComicDraft(project: Pick<SavedProject, "_id" | "revision">, signal?: AbortSignal) {
  const response = await request("/comics/draft", {
    projectId: project._id, revision: String(project.revision),
  }, { signal });
  return decodeComicFile(await response.blob());
}

export async function publishSavedComic(
  project: SavedProject,
  options: { notify?: boolean; publishAt?: number; season?: number; seriesId?: Id<"series">; seriesTitle?: string; tags?: SeriesTag[]; description: string },
  onProgress: (completed: number) => void,
): Promise<{ publicationId: Id<"publications"> } | { scheduledAt: number }> {
  const comic = await loadComicDraft(project);
  const { pageImage, episodeImages } = await import("./export");
  const form = new FormData();
  form.set("description", options.description);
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
  let part = 0;
  function append(image: Blob, name = "page") {
    size += image.size;
    if (image.size > maxPublicationPageSize || size > maxComicFileSize) {
      throw new ComicRequestError("La publication dépasse 80 Mio au total ou 5 Mio par image.", 413);
    }
    form.append(name, image, `${name}-${++part}.jpg`);
  }
  if (comic.webtoon) append(await pageImage(coverPage(comic), "image/jpeg", { maxSide: 1200, quality: 0.92 }), "cover");
  for (const [index, page] of comic.pages.entries()) {
    if (comic.webtoon) {
      for await (const image of episodeImages(page)) append(image);
    } else {
      append(await pageImage(page, "image/jpeg", { maxSide: 2400, quality: 0.92 }));
    }
    onProgress(index + 1);
  }
  const response = await request("/comics/publication", {
    projectId: project._id, revision: String(project.revision),
  }, { method: "POST", body: form });
  return response.json();
}
