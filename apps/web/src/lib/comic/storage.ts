import { deepEqual } from "@tanstack/react-router";
import { database, draftIndex, seriesIndex, storeName } from "./draft-db";
import type { Comic } from "./model";
import { sampleComic } from "./sample";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";

export type CloudRevision = {
  projectId: Id<"comicProjects">;
  ownerId: string;
  revision: number;
};

export type LocalComicDraft = {
  comic: Comic;
  draftKey: string;
  cloud?: CloudRevision & { clean: boolean };
  updatedAt?: number;
};

export type DraftSummary = {
  draftId?: string;
  draftKey?: string;
  folder?: LocalFolder;
  defaultExample?: boolean;
  targetSeries?: string;
  projectId?: string;
  title: string;
  webtoon?: boolean;
  pageCount: number;
  updatedAt?: number;
};

const draftPrefix = "draft:";
export const currentDraftKey = "current";

export function draftStorageKey(draftKey: string) {
  return draftPrefix + draftKey;
}

export function localDraftKey(item: DraftSummary) {
  if (item.folder) return `shelf:${item.folder}:${item.draftKey}`;
  return item.draftId ? draftStorageKey(item.draftId) : currentDraftKey;
}

async function readEntry<T>(key: string) {
  const db = await database();
  return new Promise<T | undefined>((resolve, reject) => {
    const request = db.transaction(storeName).objectStore(storeName).get(key);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function writeEntry(key: string, entry: LocalComicDraft | Thumbnail) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.objectStore(storeName).put(entry, key);
  });
}

export async function readDraft(key: string) {
  const stored = await readEntry<LocalComicDraft | Comic>(key);
  if (!stored) return;
  return "comic" in stored ? stored : { comic: stored, draftKey: crypto.randomUUID() };
}

// Une première visite ne doit pas créer le brouillon historique ni charger ses planches.
export async function hasCurrentDraft() {
  const db = await database();
  return new Promise<boolean>((resolve, reject) => {
    const request = db.transaction(storeName).objectStore(storeName).getKey(currentDraftKey);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result !== undefined);
  });
}

function draftSummary(key: string, entry: LocalComicDraft | Comic, ownerId?: string, folder?: LocalFolder): DraftSummary | undefined {
  if (!entry || typeof entry !== "object") return;
  const { comic, cloud, draftKey, updatedAt } = "comic" in entry
    ? entry : { comic: entry, cloud: undefined, draftKey: undefined, updatedAt: undefined };
  if (!comic?.pages?.length || typeof comic.title !== "string") return;
  // Seul le menu d’une série a besoin des copies modifiées des projets du compte.
  if (cloud && (!ownerId || cloud.ownerId !== ownerId || cloud.clean)) return;
  if (!cloud && !folder && key !== currentDraftKey && !key.startsWith(draftPrefix)) return;
  // Les anciens brouillons remplacés sur place peuvent avoir changé de draftKey.
  const draftId = folder ? draftKey : key.startsWith(draftPrefix) ? key.slice(draftPrefix.length) : undefined;
  return {
    draftId, draftKey, folder, projectId: cloud?.projectId, title: comic.title,
    // Les anciennes versions enregistraient la démo au premier lancement. Une retouche en fait une création.
    defaultExample: key === currentDraftKey && comic.title === sampleComic.title && deepEqual(comic, sampleComic),
    webtoon: comic.webtoon, targetSeries: comic.targetSeries, pageCount: comic.pages.length,
    updatedAt: updatedAt !== undefined && Number.isFinite(new Date(updatedAt).getTime()) ? updatedAt : undefined,
  };
}

export type LocalFolder = "archive" | "trash";

export async function listLocalDrafts(series?: { seriesId: string; ownerId?: string }, folder?: LocalFolder) {
  const prefix = folder && `shelf:${folder}:`;
  const db = await database();
  return new Promise<DraftSummary[]>((resolve, reject) => {
    const summaries: DraftSummary[] = [];
    // L’index évite de relire les planches des autres séries à chaque ouverture du menu.
    const tx = db.transaction(storeName);
    tx.onabort = () => reject(tx.error);
    const store = tx.objectStore(storeName);
    const request = series
      ? store.index(seriesIndex).openCursor(series.seriesId)
      : store.openCursor(prefix
        ? IDBKeyRange.bound(prefix, prefix + "\uffff")
        : IDBKeyRange.bound(currentDraftKey, draftStorageKey("\uffff")));
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve(summaries.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)));
        return;
      }
      const summary = draftSummary(String(cursor.primaryKey), cursor.value, series?.ownerId, folder);
      if (summary) summaries.push(summary);
      cursor.continue();
    };
  });
}

export async function findLocalDraft(draftKey: string) {
  const db = await database();
  const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
    const request = db.transaction(storeName).objectStore(storeName).index(draftIndex).getAllKeys(draftKey);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  const exact = draftStorageKey(draftKey);
  const storageKey = keys.includes(exact) ? exact : keys.find((key): key is string =>
    typeof key === "string" && (key === currentDraftKey || key.startsWith(draftPrefix)),
  );
  if (!storageKey) return;
  const draft = await readDraft(storageKey);
  if (draft?.draftKey === draftKey) return { storageKey, draft };
}

export async function hasLocalChanges(project: { _id: string; ownerId: string; draftKey: string }) {
  const [saved, local] = await Promise.all([readDraft(`cloud:${project._id}`), findLocalDraft(project.draftKey)]);
  return [saved, local?.draft].some(item =>
    item?.cloud?.projectId === project._id && item.cloud.ownerId === project.ownerId && !item.cloud.clean,
  );
}

// A single channel per tab receives only writes originating in other tabs.
let updates: BroadcastChannel | undefined;
function draftUpdates() {
  if (typeof window !== "undefined" && window.BroadcastChannel) {
    updates ??= new window.BroadcastChannel("easy-comics-drafts");
  }
  return updates;
}

export function watchDraft(draftKey: string, onChange: () => void) {
  const channel = draftUpdates();
  function receive(event: MessageEvent) {
    if (event.data === draftKey || event.data?.draftKey === draftKey) onChange();
  }
  channel?.addEventListener("message", receive);
  return () => channel?.removeEventListener("message", receive);
}

type DraftWrite = { key: string; seriesId?: string; draftKey: string; local?: DraftSummary };
const draftListeners = new Set<(write: DraftWrite) => void>();

export function watchDraftWrites(notify: (write: DraftWrite) => void) {
  const channel = draftUpdates();
  function receive(event: MessageEvent<DraftWrite | string>) {
    if (typeof event.data !== "string") notify(event.data);
  }
  // BroadcastChannel ne reçoit pas les sauvegardes des autres éditeurs de ce même atelier.
  draftListeners.add(notify);
  channel?.addEventListener("message", receive);
  return () => {
    draftListeners.delete(notify);
    channel?.removeEventListener("message", receive);
  };
}

export async function writeDraft(key: string, draft: LocalComicDraft) {
  const entry = { ...draft, updatedAt: Date.now() };
  await writeEntry(key, entry);
  notifyDraft(key, entry);
}

export function notifyDraft(key: string, draft: LocalComicDraft, removed = false, folder?: LocalFolder) {
  const local = removed ? undefined : draftSummary(key, draft, undefined, folder);
  const change = { key, seriesId: draft.comic.targetSeries, draftKey: draft.draftKey, local };
  draftListeners.forEach((notify) => notify(change));
  draftUpdates()?.postMessage(change);
}

export function saveLocalBackup(comic: Comic) {
  const draftKey = crypto.randomUUID();
  return writeDraft(draftStorageKey(draftKey), {
    draftKey, comic: { ...comic, title: `${comic.title.slice(0, 100)} · Sauvegarde` },
  });
}

type Thumbnail = { revision: number; image: Blob };

export async function readThumbnail({ ownerId, projectId, revision }: CloudRevision) {
  const stored = await readEntry<Thumbnail>(`thumbnail:${ownerId}:${projectId}`);
  return stored?.revision === revision ? stored.image : undefined;
}

export function writeThumbnail({ ownerId, projectId, revision }: CloudRevision, image: Blob) {
  return writeEntry(`thumbnail:${ownerId}:${projectId}`, { revision, image });
}

// Ne jamais effacer les projets locaux indépendants ni ceux d’un autre compte.
export async function removeProjectCache({ ownerId, _id }: { ownerId: string; _id?: string }) {
  const db = await database();
  const prefix = `thumbnail:${ownerId}:`;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    const request = tx.objectStore(storeName).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const key = String(cursor.key);
      const cloud = cursor.value?.cloud;
      if ((cloud?.ownerId === ownerId && (!_id || cloud.projectId === _id)) ||
          (_id ? key === prefix + _id : key.startsWith(prefix))) cursor.delete();
      cursor.continue();
    };
  });
}
