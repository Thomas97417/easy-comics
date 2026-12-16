import { expect, test } from "bun:test";
import { IDBFactory } from "fake-indexeddb";
import { newPage } from "./model";
import { draftStorageKey, findLocalDraft, listLocalDrafts } from "./storage";

test("l’index des séries retrouve les brouillons existants sans changer leur clé de stockage", async () => {
  const previous = globalThis.indexedDB;
  globalThis.indexedDB = new IDBFactory();
  try {
    const draftId = crypto.randomUUID();
    const storageKey = draftStorageKey(draftId);
    const draft = {
      draftKey: crypto.randomUUID(),
      comic: { title: "Avant la mise à jour", targetSeries: "dragon", pages: [newPage("Page 1")] },
    };
    await new Promise((resolve, reject) => {
      const request = indexedDB.open("easy-comics", 2);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore("drafts");
        store.createIndex("by_draft_key", "draftKey");
        store.put(draft, storageKey);
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => { request.result.close(); resolve(); };
    });

    const drafts = await listLocalDrafts({ seriesId: "dragon" });
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ draftId, draftKey: draft.draftKey, title: draft.comic.title });
    expect(await findLocalDraft(draft.draftKey)).toEqual({ storageKey, draft });
  } finally {
    await new Promise((resolve) => { indexedDB.deleteDatabase("easy-comics").onsuccess = resolve; });
    globalThis.indexedDB = previous;
  }
});
