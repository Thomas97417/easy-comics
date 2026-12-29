import type { SavedProject } from "./cloud";
import { findLocalDraft, readDraft, type LocalComicDraft } from "./storage";

type LocalProject = { storageKey: string; draft?: LocalComicDraft };

// Une copie en attente de synchronisation reste prioritaire dans l’éditeur.
// Les aperçus et la publication doivent toujours refléter la révision du compte.
export async function localProject(
  project: SavedProject, mode: "studio" | "saved", signal?: AbortSignal,
): Promise<LocalProject> {
  const { _id, ownerId, draftKey, revision, title, archiveRevision = revision } = project;
  const storageKey = `cloud:${_id}`;
  function owned(draft?: LocalComicDraft) {
    return draft?.draftKey === draftKey && draft.cloud?.projectId === _id && draft.cloud.ownerId === ownerId;
  }
  function synced(draft?: LocalComicDraft) {
    if (!draft?.cloud?.clean || !owned(draft) || !draft.comic?.pages?.length) return;
    // Convex garantit que seules les métadonnées ont changé depuis archiveRevision.
    if (!(draft.cloud.revision >= archiveRevision && draft.cloud.revision <= revision)) return;
    return { ...draft, cloud: { ...draft.cloud, revision }, comic: { ...draft.comic, title, targetSeries: project.targetSeries } };
  }

  signal?.throwIfAborted();
  const stored = await readDraft(storageKey).catch(() => undefined);
  signal?.throwIfAborted();
  if (mode === "studio" && owned(stored) && !stored?.cloud?.clean) return { storageKey, draft: stored };
  const saved = synced(stored);
  if (mode === "saved" && saved) return { storageKey, draft: saved };

  // Le premier enregistrement sur le compte peut avoir conservé la clé locale d’origine.
  const local = await findLocalDraft(draftKey).catch(() => undefined);
  signal?.throwIfAborted();
  if (local && owned(local.draft)) {
    if (mode === "studio" && !local.draft.cloud?.clean) return local;
    return { storageKey: local.storageKey, draft: synced(local.draft) ?? saved };
  }
  return { storageKey, draft: saved };
}
