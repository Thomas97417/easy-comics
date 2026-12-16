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
  title: string;
  webtoon?: boolean;
  pageCount: number;
  updatedAt?: number;
};

const storeName = "drafts";
const draftIndex = "by_draft_key";
const draftPrefix = "draft:";
export const currentDraftKey = "current";
let connection: Promise<IDBDatabase> | undefined;

export function draftStorageKey(draftKey: string) {
  return draftPrefix + draftKey;
}

function database() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    // Garder le nom d’origine pour retrouver les brouillons créés avant le passage à Trame.
    const request = indexedDB.open("easy-comics", 2);
    request.onupgradeneeded = (event) => {
      const store = event.oldVersion === 0
        ? request.result.createObjectStore(storeName)
        : request.transaction!.objectStore(storeName);
      store.createIndex(draftIndex, "draftKey");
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

export async function listLocalDrafts() {
  const db = await database();
  return new Promise<DraftSummary[]>((resolve, reject) => {
    const summaries: DraftSummary[] = [];
    // Parcourir les brouillons un par un, sans charger les miniatures ni les copies du compte.
    const range = IDBKeyRange.bound(currentDraftKey, draftStorageKey("\uffff"));
    const request = db.transaction(storeName).objectStore(storeName).openCursor(range);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve(summaries.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)));
        return;
      }
      const entry: LocalComicDraft | Comic = cursor.value;
      const key = String(cursor.key);
      const { comic, cloud, updatedAt } = "comic" in entry ? entry : { comic: entry, cloud: undefined, updatedAt: undefined };
      if (!cloud && comic.pages.length && (key === currentDraftKey || key.startsWith(draftPrefix))) {
        // Les anciens brouillons remplacés sur place peuvent avoir changé de draftKey.
        const draftId = key === currentDraftKey ? undefined : key.slice(draftPrefix.length);
        summaries.push({ draftId, title: comic.title, webtoon: comic.webtoon, pageCount: comic.pages.length, updatedAt });
      }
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
    if (event.data === draftKey) onChange();
  }
  channel?.addEventListener("message", receive);
  return () => channel?.removeEventListener("message", receive);
}

export async function writeDraft(key: string, draft: LocalComicDraft) {
  await writeEntry(key, { ...draft, updatedAt: Date.now() });
  draftUpdates()?.postMessage(draft.draftKey);
}

type Thumbnail = { revision: number; image: Blob };

export async function readThumbnail({ ownerId, projectId, revision }: CloudRevision) {
  const stored = await readEntry<Thumbnail>(`thumbnail:${ownerId}:${projectId}`);
  return stored?.revision === revision ? stored.image : undefined;
}

export function writeThumbnail({ ownerId, projectId, revision }: CloudRevision, image: Blob) {
  return writeEntry(`thumbnail:${ownerId}:${projectId}`, { revision, image });
}
