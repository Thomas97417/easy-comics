import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { useHydrated } from "@tanstack/react-router";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useCallback, useState } from "react";
import { toast } from "@/components/ui/toast";
import type { Publication, ReadingMode } from "@/lib/comic/reader";
import {
  parseProgress, readMode, readReaderValue, saveMode, saveProgress, seriesProgressKey, type ReadingProgress,
} from "@/lib/comic/reading-progress";

// undefined pendant la résolution de la session, null uniquement pour les visiteurs.
export function useReadingAccount(targetId: Id<"series"> | Id<"publications">) {
  const hydrated = useHydrated();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const account = useQuery(api.comicReading.get, hydrated && isAuthenticated ? { targetId } : "skip");
  if (!hydrated || isLoading) return undefined;
  return isAuthenticated ? account ?? undefined : null;
}

export type ReadingAccount = ReturnType<typeof useReadingAccount>;

function syncError() {
  toast.error("Impossible de synchroniser la lecture avec votre compte.");
}

export function useReaderStorage(publication: Publication, account: ReadingAccount, startAtEnd: boolean) {
  const { _id, series } = publication;
  const hasNext = !!publication.nextChapter;
  const key = series ? seriesProgressKey(series._id) : `trame:reading:chapter:${_id}`;
  const expectedUserId = account?.userId;
  const save = useMutation(api.comicReading.save);
  const setMode = useMutation(api.comicReading.setMode).withOptimisticUpdate((store, args) => {
    // Si le chapitre suivant s’ouvre avant la réponse du serveur, il garde le mode choisi.
    for (const entry of store.getAllQueries(api.comicReading.get)) {
      if (entry.value?.userId === args.expectedUserId) {
        store.setQuery(api.comicReading.get, entry.args, { ...entry.value, mode: args.mode });
      }
    }
  });

  // Une mise à jour depuis un autre appareil ne doit pas déplacer la lecture en cours.
  const [preference, setPreference] = useState<ReadingMode>(() => account === null ? readMode() : account?.mode ?? "page");
  const [initial] = useState(() => {
    if (startAtEnd) return;
    const saved = account === null ? parseProgress(readReaderValue(key)) : account?.progress;
    if (saved?.publicationId === _id) return saved;
  });

  function changeMode(mode: ReadingMode) {
    setPreference(mode);
    if (account === null) saveMode(mode);
    else if (expectedUserId) void setMode({ expectedUserId, mode }).catch(syncError);
  }

  const persist = useCallback((progress: ReadingProgress, reachedEnd?: boolean) => {
    if (expectedUserId) {
      void save({ expectedUserId, reachedEnd, progress: { ...progress, publicationId: _id } }).catch(syncError);
    } else {
      saveProgress(key, progress, series?.chapter, reachedEnd, hasNext);
    }
  }, [_id, expectedUserId, key, save, series?.chapter, hasNext]);

  return {
    mode: preference === "spread" && publication.pageCount < 2 ? "page" : preference,
    changeMode,
    initial,
    persist: account === undefined ? undefined : persist,
  };
}
