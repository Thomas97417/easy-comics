import type { Comic } from "./model";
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
  targetSeries?: string;
  projectId?: string;
  title: string;
  webtoon?: boolean;
  pageCount: number;
  updatedAt?: number;
};

const storeName = "drafts";
const draftIndex = "by_draft_key";
const seriesIndex = "by_target_series";
const draftPrefix = "draft:";
export const currentDraftKey = "current";
let connection: Promise<IDBDatabase> | undefined;

export function draftStorageKey(draftKey: string) {
  return draftPrefix + draftKey;
}

function database() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    // Garder le nom d’origine pour retrouver les brouillons créés avant le passage à Trame.
    const request = indexedDB.open("easy-comics", 3);
    request.onupgradeneeded = (event) => {
      const store = event.oldVersion === 0
        ? request.result.createObjectStore(storeName)
        : request.transaction!.objectStore(storeName);
      if (event.oldVersion < 2) store.createIndex(draftIndex, "draftKey");
      store.createIndex(seriesIndex, "comic.targetSeries");
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        connection = undefined;
      };
      resolve(db);
    };
  }).catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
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

function draftSummary(key: string, entry: LocalComicDraft | Comic, ownerId?: string): DraftSummary | undefined {
  const { comic, cloud, draftKey, updatedAt } = "comic" in entry
    ? entry : { comic: entry, cloud: undefined, draftKey: undefined, updatedAt: undefined };
  if (!comic.pages.length) return;
  // Seul le menu d’une série a besoin des copies modifiées des projets du compte.
  if (cloud ? cloud.ownerId !== ownerId || cloud.clean : key !== currentDraftKey && !key.startsWith(draftPrefix)) return;
  // Les anciens brouillons remplacés sur place peuvent avoir changé de draftKey.
  const draftId = key.startsWith(draftPrefix) ? key.slice(draftPrefix.length) : undefined;
  return {
    draftId, draftKey, projectId: cloud?.projectId, title: comic.title,
    webtoon: comic.webtoon, targetSeries: comic.targetSeries, pageCount: comic.pages.length, updatedAt,
  };
}

export async function listLocalDrafts(series?: { seriesId: string; ownerId?: string }) {
  const db = await database();
  return new Promise<DraftSummary[]>((resolve, reject) => {
    const summaries: DraftSummary[] = [];
    // L’index évite de relire les planches des autres séries à chaque ouverture du menu.
    const store = db.transaction(storeName).objectStore(storeName);
    const request = series
      ? store.index(seriesIndex).openCursor(series.seriesId)
      : store.openCursor(IDBKeyRange.bound(currentDraftKey, draftStorageKey("\uffff")));
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve(summaries.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)));
        return;
      }
      const summary = draftSummary(String(cursor.primaryKey), cursor.value, series?.ownerId);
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
  const change = { key, seriesId: draft.comic.targetSeries, draftKey: draft.draftKey, local: draftSummary(key, entry) };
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
