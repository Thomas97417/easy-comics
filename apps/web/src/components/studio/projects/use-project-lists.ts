import { QueryClientContext } from "@tanstack/react-query";
import { useConvex, useConvexAuth } from "convex/react";
import { useContext, useEffect, useEffectEvent, useState } from "react";
import { useRouteList } from "@/hooks/use-route-list";
import { groupProjects } from "@/lib/comic/project-groups";
import { studioProjects, studioSeries } from "@/lib/comic/route-lists";
import { currentDraftKey, draftStorageKey, listLocalDrafts, watchDraftWrites, type DraftSummary } from "@/lib/comic/storage";
import { prefetchThumbnails } from "@/lib/comic/thumbnail";

const visibleRows = 7;

function useLocalProjects() {
  const [drafts, setDrafts] = useState<DraftSummary[] | null>();
  useEffect(() => {
    let active = true;
    let ready = false;
    const entries = new Map<string, DraftSummary | undefined>();
    const publish = () => setDrafts([...entries.values()].filter((item) => item !== undefined));

    // Conserver les écritures intervenues pendant la lecture initiale, y compris les
    // passages sur le compte. Une sauvegarde ne doit pas relire toutes les planches.
    const unsubscribe = watchDraftWrites(({ key, local }) => {
      if (!ready) {
        entries.set(key, local);
      } else if (local) {
        entries.set(key, local);
        publish();
      } else if (entries.delete(key)) {
        publish();
      }
    });
    void listLocalDrafts().then((items) => {
      if (!active) return;
      for (const draft of items) {
        const key = draft.draftId ? draftStorageKey(draft.draftId) : currentDraftKey;
        if (!entries.has(key)) entries.set(key, draft);
      }
      ready = true;
      publish();
    }, () => { if (active) setDrafts(null); });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return drafts;
}

export function useProjectLists(ownerId?: string) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const account = useRouteList(studioProjects, isAuthenticated ? {} : "skip");
  const series = useRouteList(studioSeries, isAuthenticated ? {} : "skip");
  // Ne pas couper une série entre deux pages, ni exclure ses anciens chapitres de la recherche.
  useEffect(() => {
    if (account.status === "CanLoadMore") account.loadMore();
    if (series.status === "CanLoadMore") series.loadMore();
  }, [account, series]);
  const drafts = useLocalProjects();
  const ready = !isLoading && drafts !== undefined &&
    (!isAuthenticated || (account.status === "Exhausted" && series.status === "Exhausted"));
  const groups = ready ? groupProjects(account.results, drafts ?? [], series.results) : [];
  const client = useConvex();
  const queries = useContext(QueryClientContext);
  const previews = groups.slice(0, visibleRows).flatMap(({ items }) => {
    const { project } = items[0]!;
    return "_id" in project && project.hasThumbnail ? [project] : [];
  });
  const covers = previews.map((item) => `${item._id}:${item.revision}`).join();
  const preload = useEffectEvent(() => {
    if (queries && isAuthenticated && ownerId) {
      prefetchThumbnails(queries, client, ownerId, previews, visibleRows);
    }
  });
  // La liste est recréée à chaque rendu de l’atelier, même quand les couvertures n’ont pas changé.
  useEffect(() => { preload(); }, [queries, client, ownerId, isAuthenticated, covers]);

  if (!ready) return;
  return { groups, isAuthenticated, localUnavailable: drafts === null };
}

export type ProjectLists = NonNullable<ReturnType<typeof useProjectLists>>;
