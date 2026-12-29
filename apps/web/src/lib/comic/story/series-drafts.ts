import { seriesShift, type SeriesMember, type SeriesProposal } from "@my-better-t-app/backend/agent/story-series";
import { database, draftIndex, storeName } from "../draft-db";
import type { ProjectGroup } from "../project-groups";
import { currentDraftKey, draftStorageKey, hasLocalChanges, listLocalDrafts, notifyDraft, type LocalComicDraft } from "../storage";
import { linkedChapters, readChapterLinks, withFamily, type ChapterLink } from "./chapter-drafts";

export function seriesMembers(links: ChapterLink[], groups: ProjectGroup[], active: ChapterLink,
  webtoon: boolean, ownerId: string): SeriesMember[] | undefined {
  const sources = links.length ? links : [active];
  const chapters = linkedChapters(sources, groups);
  if (chapters.length !== sources.length || !chapters.some(c => c.draftKey === active.draftKey && c.title === active.title) ||
    chapters.some(({ project }) => !!project.webtoon !== webtoon || !project.title.trim() ||
      ("_id" in project && (project.ownerId !== ownerId || project.publicationId || project.scheduledAt || project.folder)))) return;
  return chapters.map(({ number, title, draftKey, project }) => ({
    number, title, draftKey, ...("_id" in project && { projectId: project._id, revision: project.revision }),
  }));
}

export function sameMembers(snapshot: SeriesMember[], current?: SeriesMember[]) {
  return current?.length === snapshot.length && snapshot.every((item, index) => {
    const member = current[index];
    return member.draftKey === item.draftKey && member.number === item.number && member.title === item.title &&
      member.projectId === item.projectId && member.revision === item.revision;
  });
}

const changed = "Les brouillons ont changé. Vérifie les chapitres et demande une nouvelle proposition.";

export async function lastLocalChapter(ownerId: string, seriesId: string, chapterCount: number) {
  const [links, drafts] = await Promise.all([
    readChapterLinks({ ownerId, seriesId, draftKey: "" }),
    listLocalDrafts({ ownerId, seriesId }),
  ]);
  return Math.max(chapterCount + (drafts.some(d => !d.projectId) ? 1 : 0), ...links.map(link => link.number));
}

// Relire les destinations avant l’appel réseau puis à l’écriture. Une seule
// transaction locale pour tous les brouillons, sans toucher aux pages ni aux cartes.
export async function seriesDrafts(ownerId: string, proposal: SeriesProposal, seriesId?: string) {
  const { members, source, webtoon, target } = proposal;
  const active = members.find(member => member.number === source);
  if (!active) throw new Error(changed);
  if (seriesId && members.every(m => m.projectId)) return;
  if (!seriesId) {
    if (target && await lastLocalChapter(ownerId, target.id, target.chapterCount) > target.after) throw new Error(changed);
    for (const { draftKey, projectId, number } of members) {
      if (projectId && await hasLocalChanges({ _id: projectId, ownerId, draftKey }))
        throw new Error(`Enregistre les modifications du chapitre ${number} sur ton compte avant de le rattacher.`);
    }
  }

  const db = await database();
  const updates = new Map<string, LocalComicDraft>();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, seriesId ? "readwrite" : "readonly");
    const store = tx.objectStore(storeName);
    tx.onabort = () => reject(new Error(changed));
    tx.oncomplete = () => resolve();
    if (target) withFamily(store, { ownerId, seriesId: target.id, draftKey: active.draftKey }, links => {
      const shift = seriesShift(members, target.after);
      if (links.some(link => members.some(m => link.number === m.number + shift && link.draftKey !== m.draftKey))) tx.abort();
    });
    withFamily(store, { ownerId, draftKey: active.draftKey }, links => {
      if (!links.length && members.length === 1) return;
      // Une reprise ne doit jamais inclure les nouveaux chapitres ajoutés depuis l’accord.
      if ((!seriesId && links.length !== members.length) ||
          members.some(m => !links.some(l => l.number === m.number && l.draftKey === m.draftKey))) tx.abort();
    });
    for (const member of members) {
      if (member.projectId) continue;
      const keys = store.index(draftIndex).getAllKeys(member.draftKey);
      keys.onsuccess = () => {
        const activeKeys = keys.result.filter((key): key is string => typeof key === "string" &&
          (key === currentDraftKey || key.startsWith(draftStorageKey(""))));
        if (activeKeys.length !== 1) return tx.abort();
        const key = activeKeys[0];
        const read = store.get(key);
        read.onsuccess = () => {
          const draft: LocalComicDraft | undefined = read.result;
          if (!draft || draft.draftKey !== member.draftKey || draft.cloud || !draft.comic.pages.length ||
              !!draft.comic.webtoon !== webtoon || draft.comic.title !== member.title ||
              (draft.comic.targetSeries && draft.comic.targetSeries !== seriesId)) return tx.abort();
          if (!seriesId || draft.comic.targetSeries === seriesId) return;
          const linked = { ...draft, comic: { ...draft.comic, targetSeries: seriesId } };
          store.put(linked, key);
          updates.set(key, linked);
        };
      };
    }
  });
  for (const [key, draft] of updates) notifyDraft(key, draft);
}
