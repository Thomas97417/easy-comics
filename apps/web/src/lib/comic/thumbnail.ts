import { loadComicDraft, type SavedProject } from "./cloud";
import type { ComicPage } from "./model";
import { readThumbnail, writeThumbnail } from "./storage";

function reference({ _id, ownerId, revision }: SavedProject) {
  return { projectId: _id, ownerId, revision };
}

export async function cacheThumbnail(project: SavedProject, page: ComicPage) {
  const { pageImage } = await import("./export");
  const image = await pageImage(page, "image/jpeg", { maxSide: 600, quality: 0.85 });
  // Private browsing or a full disk should not prevent a preview.
  await writeThumbnail(reference(project), image).catch(() => undefined);
  return image;
}

// Older projects and other devices have no cached image. Open just one
// archive at a time since a single draft can contain up to 80 MiB of assets.
let pending = Promise.resolve();

export async function loadThumbnail(project: SavedProject, signal: AbortSignal) {
  const image = await readThumbnail(reference(project)).catch(() => undefined);
  if (image) return image;

  const task = pending.then(async () => {
    signal.throwIfAborted();
    const comic = await loadComicDraft(project, signal);
    signal.throwIfAborted();
    return cacheThumbnail(project, comic.pages[0]);
  });
  pending = task.then(() => undefined, () => undefined);
  return task;
}
