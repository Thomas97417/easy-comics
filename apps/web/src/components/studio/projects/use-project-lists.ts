import { QueryClientContext } from "@tanstack/react-query";
import { useConvex, useConvexAuth } from "convex/react";
import { useContext, useEffect, useEffectEvent } from "react";
import { useLocalProjects } from "@/hooks/use-local-projects";
import { useCompleteRouteList } from "@/hooks/use-route-list";
import { groupProjects } from "@/lib/comic/project-groups";
import { studioProjects, studioSeries } from "@/lib/comic/route-lists";
import { prefetchThumbnails } from "@/lib/comic/thumbnail";

const visibleRows = 7;

export function useProjectLists(ownerId: string | undefined, showThumbnails: boolean) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const account = useCompleteRouteList(studioProjects, isAuthenticated ? {} : "skip");
  const series = useCompleteRouteList(studioSeries, isAuthenticated ? {} : "skip");
  const drafts = useLocalProjects();
  const ready = !isLoading && drafts !== undefined && (!isAuthenticated || (!!account && !!series));
  const groups = ready ? groupProjects(account ?? [], drafts ?? [], series ?? []) : [];
  const client = useConvex();
  const queries = useContext(QueryClientContext);
  const previews = groups.slice(0, visibleRows).flatMap(({ items }) => {
    const { project } = items[0]!;
    return "_id" in project && project.hasThumbnail ? [project] : [];
  });
  const covers = previews.map((item) => `${item._id}:${item.revision}`).join();
  const preload = useEffectEvent(() => {
    if (showThumbnails && queries && isAuthenticated && ownerId) {
      prefetchThumbnails(queries, client, ownerId, previews, visibleRows);
    }
  });
  // La liste est recréée à chaque rendu de l’atelier, même quand les couvertures n’ont pas changé.
  useEffect(() => { preload(); }, [showThumbnails, queries, client, ownerId, isAuthenticated, covers]);

  if (!ready) return;
  return { groups, isAuthenticated, localUnavailable: drafts === null };
}

export type ProjectLists = NonNullable<ReturnType<typeof useProjectLists>>;
