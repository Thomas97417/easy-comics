import { database, storeName } from "./draft-db";
import type { Comic } from "./model";
import { copyTitle, storeIndependentDraft } from "./project-import";
import {
  currentDraftKey, draftStorageKey, notifyDraft, readDraft,
  type DraftSummary, type LocalComicDraft, type LocalFolder,
} from "./storage";

function activeKey(item: DraftSummary) {
  return item.draftId ? draftStorageKey(item.draftId) : currentDraftKey;
}

export async function duplicateDraft(item: DraftSummary) {
  const draft = await readDraft(activeKey(item));
  if (!draft || draft.cloud || (item.draftKey && item.draftKey !== draft.draftKey)) throw new Error("Brouillon indisponible.");
  return storeIndependentDraft({ ...draft.comic, title: copyTitle(draft.comic.title) });
}

export type LocalMove = LocalFolder | "restore" | "purge";

// Lecture et déplacement atomiques. Une sauvegarde plus récente ou liée au compte reste intacte.
export async function moveDraft(item: DraftSummary, folder: LocalFolder | undefined, operation: LocalMove) {
  if ((operation === "purge" && folder !== "trash") || (operation === "restore" && !folder)
      || (operation === "archive" && folder) || (operation === "trash" && folder === "trash")) {
    throw new Error("Déplacement impossible.");
  }
  const key = folder ? `shelf:${folder}:${item.draftKey}` : activeKey(item);
  const draftKey = item.draftKey ?? crypto.randomUUID();
  const destination = operation === "restore" ? draftStorageKey(draftKey) : `shelf:${operation}:${draftKey}`;
  const db = await database();
  const moved = await new Promise<LocalComicDraft>((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const read = store.get(key);
    tx.onabort = () => reject(tx.error ?? new Error("Le brouillon a changé."));
    read.onsuccess = () => {
      const row: LocalComicDraft | Comic | undefined = read.result;
      const draft = row && ("comic" in row ? row : { comic: row, draftKey });
      if (!draft || draft.cloud || draft.draftKey !== draftKey || draft.updatedAt !== item.updatedAt) {
        tx.abort();
        return;
      }
      if (operation !== "purge") store.add(draft, destination);
      store.delete(key);
      tx.oncomplete = () => resolve(draft);
    };
  });
  notifyDraft(key, moved, true);
  if (operation !== "purge") notifyDraft(destination, moved);
}
