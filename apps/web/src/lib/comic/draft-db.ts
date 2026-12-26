export const storeName = "drafts";
export const draftIndex = "by_draft_key";
export const seriesIndex = "by_target_series";
let connection: Promise<IDBDatabase> | undefined;

export function database() {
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
