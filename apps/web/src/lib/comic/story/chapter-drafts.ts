import type { ChapterDestination } from "@my-better-t-app/backend/agent/story-edits";
import { database, storeName } from "../draft-db";
import type { Comic } from "../model";
import { projectSeriesId, type PickerProject, type ProjectGroup } from "../project-groups";
import { draftStorageKey, notifyDraft, type LocalComicDraft } from "../storage";
import { blankComic } from "../webtoon";
import { changePlan, type StoryPlan } from "./plan";

export type ChapterAddress = { ownerId: string; draftKey: string; seriesId?: string };
export type ChapterLink = { number: number; draftKey: string; title: string; projectId?: string };

// Le lien donne le numéro. Le catalogue de l’atelier donne le titre et la
// destination actuels, y compris après un renommage ou un passage sur le compte.
export function linkedChapters(links: ChapterLink[], groups: ProjectGroup[]) {
  const projects = new Map<string, PickerProject>();
  for (const { items } of groups) {
    for (const item of items) {
      const { project } = item;
      if (project.draftKey && !projectSeriesId(project)) projects.set(project.draftKey, item);
    }
  }
  return links.flatMap(({ number, draftKey, projectId }) => {
    const item = projects.get(draftKey);
    if (!item || (projectId && projectId !== item.search.projet)) return [];
    return [{ number, draftKey, title: item.project.title, search: item.search, project: item.project }];
  }).sort((a, b) => a.number - b.number);
}

// Le numéro de travail d’un brouillon peut précéder sa publication. Garder les
// liens hors du fichier exporté et ne jamais confondre deux comptes ou séries.
function familyKey({ ownerId, seriesId }: ChapterAddress, root: string) {
  return "chapters:" + JSON.stringify([ownerId, seriesId, seriesId ? null : root]);
}
function parentKey(ownerId: string, key: string) {
  return "chapter-parent:" + JSON.stringify([ownerId, key]);
}

export function withFamily(store: IDBObjectStore, address: ChapterAddress, read: (links: ChapterLink[], root: string) => void) {
  const parent = store.get(parentKey(address.ownerId, address.draftKey));
  parent.onsuccess = () => {
    const root = parent.result ?? address.draftKey;
    const directory = store.get(familyKey(address, root));
    directory.onsuccess = () => read(directory.result ?? [], root);
  };
}

export async function readChapterLinks(address: ChapterAddress) {
  const db = await database();
  return new Promise<ChapterLink[]>((resolve, reject) => {
    const tx = db.transaction(storeName);
    tx.onabort = () => reject(tx.error);
    withFamily(tx.objectStore(storeName), address, links => resolve(links));
  });
}

export function chapterTitle(destination: ChapterDestination) {
  return ["Chapitre " + destination.number, destination.title].filter(Boolean).join(" · ");
}

// L’ajout et son numéro sont atomiques. Un double clic ou deux onglets ne
// peuvent ni remplacer un brouillon existant ni créer deux fois ce chapitre.
export async function createChapterDraft(address: ChapterAddress, source: ChapterLink, comic: Comic,
  destination: ChapterDestination, plan: StoryPlan, series: StoryPlan) {
  const { number, draftKey } = destination;
  const title = chapterTitle(destination);
  const draft: LocalComicDraft = {
    draftKey, updatedAt: Date.now(),
    comic: changePlan({
      ...blankComic(comic.webtoon), title, targetSeries: address.seriesId,
      readingDirection: comic.readingDirection, firstPageAlone: comic.firstPageAlone,
      seriesPlot: address.seriesId ? undefined : series,
    }, "chapter", () => plan),
  };
  const key = draftStorageKey(draftKey);
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    tx.onabort = () => reject(new Error("Le brouillon n’a pas pu être créé. Vérifie les chapitres et l’espace disponible."));
    tx.oncomplete = () => resolve();
    withFamily(store, address, (links, root) => {
      if (links.some(link => link.number === number || link.draftKey === draftKey)) return tx.abort();
      const next = address.seriesId ? [...links] : links.filter(link => link.draftKey !== source.draftKey);
      if (!address.seriesId) {
        next.push(source);
        store.put(root, parentKey(address.ownerId, draftKey));
      }
      next.push({ number, draftKey, title });
      store.put(next, familyKey(address, root));
      store.add(draft, key);
    });
  });
  notifyDraft(key, draft);
}
