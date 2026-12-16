import { useLayoutEffect, useState } from "react";
import { useRouteList } from "@/hooks/use-route-list";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { studioChapters, studioDrafts } from "@/lib/comic/route-lists";
import { listLocalDrafts, watchDraftWrites, type DraftSummary } from "@/lib/comic/storage";

export function useStudioChapterLists(seriesId: OwnedSeries["_id"], draftKey: string, ownerId?: string) {
  const chapters = useRouteList(studioChapters, { seriesId });
  const drafts = useRouteList(studioDrafts, { seriesId });
  const [local, setLocal] = useState<DraftSummary[] | null>();

  useLayoutEffect(() => {
    let version = 0;
    async function refresh() {
      const request = ++version;
      const items = await listLocalDrafts({ seriesId, ownerId }).catch(() => null);
      if (request === version) setLocal(items);
    }

    // Au retour sur un onglet, ses effets reprennent après les sauvegardes des autres éditeurs.
    setLocal(undefined);
    void refresh();
    const unsubscribe = watchDraftWrites((write) => {
      // L’éditeur fournit déjà le titre et les pages du brouillon actif.
      if (write.seriesId === seriesId && write.draftKey !== draftKey) void refresh();
    });
    return () => {
      version++;
      unsubscribe();
    };
  }, [seriesId, ownerId, draftKey]);

  if (chapters.status === "LoadingFirstPage" || drafts.status === "LoadingFirstPage" || local === undefined) return;
  return { chapters, drafts, local };
}

export type StudioChapterLists = NonNullable<ReturnType<typeof useStudioChapterLists>>;
