import { useEffect, useReducer, useState } from "react";
import type { Comic } from "@/lib/comic/model";
import { sampleComic } from "@/lib/comic/sample";
import {
  currentDraftKey,
  readDraft,
  watchDraftWrites,
  writeDraft,
  type CloudRevision,
  type LocalComicDraft,
} from "@/lib/comic/storage";

type Draft = Pick<LocalComicDraft, "comic" | "draftKey">;
type HistoryGuard = (current: Draft, next: Draft) => boolean;
type History = { current: Draft; past: Draft[]; future: Draft[] };
type CloudSaves = Record<string, { reference: CloudRevision; comic?: Comic }>;

export type ComicProjectOptions = { storageKey?: string; initialDraft?: LocalComicDraft };

type Action =
  | { type: "change"; update: (comic: Comic) => Comic }
  | { type: "attach"; draftKey: string; source: Comic; linked: Comic }
  | { type: "restore"; draft: Draft }
  | { type: "undo" | "redo"; allow?: HistoryGuard };

function addToHistory({ current, past }: History, draft: Draft): History {
  return { current: draft, past: [...past.slice(-49), current], future: [] };
}

function updateHistory(history: History, action: Action): History {
  const { current, past, future } = history;
  switch (action.type) {
    case "change": {
      const comic = action.update(current.comic);
      return comic === current.comic ? history : addToHistory(history, { ...current, comic });
    }
    case "attach": {
      // Annuler un dessin ou une saisie ne doit pas détacher le projet de sa série.
      const link = (draft: Draft) => draft.draftKey !== action.draftKey ? draft : {
        ...draft, comic: draft.comic === action.source ? action.linked : { ...draft.comic, targetSeries: action.linked.targetSeries },
      };
      return { current: link(current), past: past.map(link), future: future.map(link) };
    }
    case "undo": {
      const previous = past.at(-1);
      if (!previous || action.allow?.(current, previous) === false) return history;
      return { current: previous, past: past.slice(0, -1), future: [current, ...future] };
    }
    case "redo": {
      const [next, ...remaining] = future;
      if (!next || action.allow?.(current, next) === false) return history;
      return { current: next, past: [...past, current], future: remaining };
    }
    case "restore":
      return past.length || future.length ? history : { ...history, current: action.draft };
  }
}

function draftToRestore(stored: LocalComicDraft | undefined, initial: LocalComicDraft | undefined) {
  if (!stored?.comic.pages.length) return initial;
  if (!initial?.cloud) return stored;
  const { cloud } = stored;
  return cloud?.projectId === initial.cloud.projectId &&
    cloud.ownerId === initial.cloud.ownerId &&
    (!cloud.clean || (cloud.revision === initial.cloud.revision && stored.comic.title === initial.comic.title &&
      stored.comic.targetSeries === initial.comic.targetSeries))
    ? stored
    : initial;
}

// L’éditeur modifie les pages de manière immuable. Une retouche change leur référence.
function titleOnly(saved: Comic | undefined, current: Comic) {
  return !!saved && saved.title !== current.title && saved.pages === current.pages &&
    saved.webtoon === current.webtoon && saved.coverPageId === current.coverPageId &&
    saved.readingDirection === current.readingDirection && saved.firstPageAlone === current.firstPageAlone &&
    saved.targetSeries === current.targetSeries && saved.scenario === current.scenario &&
    saved.plot === current.plot && saved.seriesPlot === current.seriesPlot;
}

export function useComicProject({ storageKey = currentDraftKey, initialDraft }: ComicProjectOptions = {}) {
  const [history, dispatch] = useReducer(updateHistory, initialDraft, (draft): History => ({
    current: draft ?? { comic: sampleComic, draftKey: crypto.randomUUID() },
    past: [], future: [],
  }));
  const [savingToCloud, setSavingToCloud] = useState(false);
  const [cloudSaves, setCloudSaves] = useState<CloudSaves>({});
  const [storage, setStorage] = useState<"opening" | "ready" | "failed">("opening");
  const [saved, setSaved] = useState<Draft>();
  const [failed, setFailed] = useState<Draft>();
  const { current } = history;
  const { comic, draftKey } = current;
  const cloudSave = cloudSaves[draftKey];

  // Les autres onglets de l’atelier conservent leur historique, même masqués.
  useEffect(() => {
    if (comic.targetSeries || cloudSave || storage !== "ready") return;
    return watchDraftWrites(write => {
      if (write.key !== storageKey || write.draftKey !== draftKey || !write.local || !write.seriesId) return;
      dispatch({ type: "attach", draftKey, source: comic, linked: { ...comic, targetSeries: write.seriesId } });
    });
  }, [storageKey, draftKey, storage, comic, cloudSave]);

  useEffect(() => {
    let active = true;
    function restore(stored: LocalComicDraft | undefined, available: boolean) {
      if (!active) return;
      const draft = draftToRestore(stored, initialDraft);
      if (draft) {
        dispatch({ type: "restore", draft });
        if (draft === stored) setSaved(draft);
        const reference = draft.cloud;
        if (reference) {
          setCloudSaves((previous) => ({
            ...previous,
            [draft.draftKey]: { reference, comic: reference.clean ? draft.comic : undefined },
          }));
        }
      }
      setStorage(available ? "ready" : "failed");
    }
    readDraft(storageKey)
      .then((draft) => restore(draft, true))
      .catch(() => restore(undefined, false));
    return () => {
      active = false;
    };
  }, [initialDraft, storageKey]);

  useEffect(() => {
    if (storage !== "ready") return;
    let active = true;
    const cloud = cloudSave && { ...cloudSave.reference, clean: cloudSave.comic === current.comic };
    writeDraft(storageKey, { ...current, cloud })
      .then(() => {
        if (active) {
          setSaved(current);
          setFailed(undefined);
        }
      })
      .catch(() => {
        if (active) setFailed(current);
      });
    return () => {
      active = false;
    };
  }, [cloudSave, current, storage, storageKey]);

  const saveStatus =
    storage === "failed" || failed === current ? "failed" : saved === current ? "saved" : "saving";
  return {
    comic,
    draftKey,
    ready: storage !== "opening",
    cloud: cloudSave?.reference,
    isCloudCurrent: cloudSave?.comic === comic,
    onlyTitleChanged: titleOnly(cloudSave?.comic, comic),
    saveStatus,
    savingToCloud,
    setSavingToCloud,
    recordCloudSave: (key: string, snapshot: Comic, reference: CloudRevision) =>
      setCloudSaves((previous) => ({ ...previous, [key]: { reference, comic: snapshot } })),
    change: (update: (comic: Comic) => Comic) => dispatch({ type: "change", update }),
    attachSeries: (linked: Comic) => dispatch({ type: "attach", draftKey, source: comic, linked }),
    undo: (allow?: HistoryGuard) => dispatch({ type: "undo", allow }),
    redo: (allow?: HistoryGuard) => dispatch({ type: "redo", allow }),
    previousDraft: history.past.at(-1),
    nextDraft: history.future[0],
    hasSnapshot: (snapshot: Comic) => comic === snapshot ||
      history.past.some(({ comic }) => comic === snapshot) || history.future.some(({ comic }) => comic === snapshot),
  } as const;
}

export type ComicProject = ReturnType<typeof useComicProject>;
