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
};

const storeName = "drafts";
export const currentDraftKey = "current";
let connection: Promise<IDBDatabase> | undefined;

function database() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("easy-comics", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        connection = undefined;
      };
      resolve(db);
    };
  });
  return connection;
}

export async function readDraft(key: string) {
  const db = await database();
  const stored = await new Promise<LocalComicDraft | Comic | undefined>((resolve, reject) => {
    const request = db.transaction(storeName).objectStore(storeName).get(key);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  if (!stored) return;
  return "comic" in stored ? stored : { comic: stored, draftKey: crypto.randomUUID() };
}

export async function writeDraft(key: string, draft: LocalComicDraft) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.objectStore(storeName).put(draft, key);
  });
}
