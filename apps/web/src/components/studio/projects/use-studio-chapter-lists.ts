import { useLayoutEffect, useState } from "react";
import { useRouteList } from "@/hooks/use-route-list";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { chapterDrafts } from "@/lib/comic/project-groups";
import { studioChapters, studioDrafts } from "@/lib/comic/route-lists";
import { listLocalDrafts, watchDraftWrites, type DraftSummary } from "@/lib/comic/storage";

export function useStudioChapterLists(seriesId: OwnedSeries["_id"] | undefined, draftKey: string, ownerId?: string) {
  const chapters = useRouteList(studioChapters, seriesId ? { seriesId } : "skip");
  const drafts = useRouteList(studioDrafts, seriesId ? { seriesId } : "skip");
  const [local, setLocal] = useState<DraftSummary[] | null>();

  useLayoutEffect(() => {
    if (!seriesId) return;
    let version = 0;
    const refresh = async () => {
      const request = ++version;
      const items = await listLocalDrafts({ seriesId, ownerId }).catch(() => null);
      if (request === version) setLocal(items);
    };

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
  return { chapters, drafts, local, combined: chapterDrafts(drafts.results, local) };
}

export type StudioChapterLists = NonNullable<ReturnType<typeof useStudioChapterLists>> & {
  numbers?: ReadonlyMap<string, number>;
};
