import { uploadFiles } from "./transfer";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { ConvexReactClient } from "convex/react";
import { loadComicDraft, type SavedProject } from "./cloud";
import { coverPage } from "@/lib/comic/webtoon";
import type { ComicPage } from "./model";
import type { Project } from "./project-groups";
import { prefetchLifetime } from "./route-lists";
import { localDraftKey, readDraft, readThumbnail, writeThumbnail, type DraftSummary } from "./storage";

export function thumbnailQuery(client: ConvexReactClient, project: Project) {
  const saved = "_id" in project;
  return queryOptions({
    queryKey: saved
      ? ["project-thumbnail", project.ownerId, project._id, project.archiveRevision ?? project.revision]
      : ["local-thumbnail", localDraftKey(project), project.draftKey, project.updatedAt],
    queryFn: ({ signal }) => saved ? loadThumbnail(client, project, signal) : localThumbnail(project, signal),
    staleTime: Infinity,
    gcTime: prefetchLifetime,
    retry: false,
  });
}

async function localThumbnail(item: DraftSummary, signal: AbortSignal) {
  const draft = await readDraft(localDraftKey(item));
  signal.throwIfAborted();
  if (!draft?.comic.pages.length || draft.cloud || (item.draftKey && item.draftKey !== draft.draftKey)) return null;
  const page = coverPage(draft.comic);
  if (!page.layers.length) return null;
  const { pageImage } = await import("./export");
  signal.throwIfAborted();
  return pageImage(page, "image/jpeg", { maxSide: 480, quality: 0.85 });
}

export function prefetchThumbnails(
  queries: QueryClient, client: ConvexReactClient, owner: string, projects: SavedProject[], limit = 3,
) {
  // Le survol ne doit jamais provoquer le téléchargement d’une archive.
  for (const project of projects.slice(0, limit)) {
    if (project.ownerId === owner && project.hasThumbnail) {
      void queries.prefetchQuery(thumbnailQuery(client, project));
    }
  }
}

function reference({ _id, ownerId, revision, archiveRevision }: SavedProject) {
  return { projectId: _id, ownerId, revision: archiveRevision ?? revision };
}

async function upload(client: ConvexReactClient, project: SavedProject, image: Blob) {
  const uploads = await uploadFiles("thumbnail", [image]);
  await client.mutation(api.comicProjects.saveThumbnail, {
    projectId: project._id, revision: project.revision, image: uploads[0],
  });
}

function remember(project: SavedProject, image: Blob) {
  // Un stockage local plein ne doit pas empêcher l’affichage.
  return writeThumbnail(reference(project), image).catch(() => undefined);
}

export async function cacheThumbnail(client: ConvexReactClient, project: SavedProject, page: ComicPage) {
  const { pageImage } = await import("./export");
  const image = await pageImage(page, "image/jpeg", { maxSide: 600, quality: 0.85 });
  if (!project.hasThumbnail) void upload(client, project, image).catch(() => undefined);
  await remember(project, image);
  return image;
}

// Limiter à une seule archive R2 à la fois pour les projets sans miniature.
let pending = Promise.resolve();

export async function loadThumbnail(client: ConvexReactClient, project: SavedProject, signal: AbortSignal) {
  const local = await readThumbnail(reference(project)).catch(() => undefined);
  signal.throwIfAborted();
  if (local) {
    if (!project.hasThumbnail) void upload(client, project, local).catch(() => undefined);
    return local;
  }
  if (project.hasThumbnail) {
    const url = await client.action(api.comicProjects.getThumbnail, {
      projectId: project._id, revision: project.revision,
    });
    signal.throwIfAborted();
    if (!url) throw new Error("Miniature indisponible.");
    const response = await fetch(url, { signal, credentials: "omit", redirect: "error" });
    if (!response.ok) throw new Error("Miniature indisponible.");
    const image = await response.blob();
    await remember(project, image);
    return image;
  }

  const task = pending.then(async () => {
    signal.throwIfAborted();
    const comic = await loadComicDraft(project, signal);
    signal.throwIfAborted();
    return cacheThumbnail(client, project, coverPage(comic));
  });
  pending = task.then(() => undefined, () => undefined);
  return task;
}
