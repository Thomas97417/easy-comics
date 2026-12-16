import { QueryClientContext } from "@tanstack/react-query";
import { useConvex, useConvexAuth } from "convex/react";
import { useContext, useEffect, useEffectEvent, useState } from "react";
import { useRouteList } from "@/hooks/use-route-list";
import { projects } from "@/lib/comic/route-lists";
import { currentDraftKey, draftStorageKey, listLocalDrafts, watchDraftWrites, type DraftSummary } from "@/lib/comic/storage";
import { prefetchThumbnails } from "@/lib/comic/thumbnail";

const visibleRows = 6;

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
  const account = useRouteList(projects, isAuthenticated ? {} : "skip");
  const drafts = useLocalProjects();
  const client = useConvex();
  const queries = useContext(QueryClientContext);
  const covers = account.results.slice(0, visibleRows)
    .map((item) => item.hasThumbnail ? `${item._id}:${item.revision}` : "").join();
  const preload = useEffectEvent(() => {
    if (queries && isAuthenticated && ownerId) {
      prefetchThumbnails(queries, client, ownerId, account.results, visibleRows);
    }
  });
  // La liste est recréée à chaque rendu de l’atelier, même quand les couvertures n’ont pas changé.
  useEffect(() => { preload(); }, [queries, client, ownerId, isAuthenticated, covers]);

  if (isLoading || drafts === undefined || (isAuthenticated && account.status === "LoadingFirstPage")) return;
  return { account: isAuthenticated ? account : null, drafts };
}

export type ProjectLists = NonNullable<ReturnType<typeof useProjectLists>>;
