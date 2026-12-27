import { convexQuery, type ConvexQueryClient } from "@convex-dev/react-query";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { PaginatedQueryArgs, PaginatedQueryReference } from "convex/react";
import type { FunctionArgs } from "convex/server";
import type { Value } from "convex/values";

export const prefetchLifetime = 45_000;

type ListContext = { queryClient: QueryClient; convexQueryClient: ConvexQueryClient };

function list<Query extends PaginatedQueryReference>(query: Query, numItems: number) {
  function page(args: PaginatedQueryArgs<Query>, cursor: string | null = null) {
    return { ...args, paginationOpts: { cursor, numItems } } as FunctionArgs<Query> & Record<string, Value>;
  }
  return { query, numItems, page };
}

export type RouteList<Query extends PaginatedQueryReference> = ReturnType<typeof list<Query>> & {
  firstPage?: (args: PaginatedQueryArgs<Query>) => { queryKey: QueryKey };
  allowSparsePages?: boolean;
};

// Les listes privées restent dans les abonnements de la session, hors du cache SSR.
function publicList<Query extends PaginatedQueryReference>(query: Query, numItems: number) {
  const base = list(query, numItems);
  function firstPage(args: PaginatedQueryArgs<Query>) {
    return convexQuery<PaginatedQueryReference>(query, base.page(args));
  }
  return {
    ...base,
    firstPage,
    async loadPublic(context: ListContext, args: PaginatedQueryArgs<Query>, preload: boolean) {
      if (import.meta.env.SSR) {
        await context.queryClient.ensureQueryData(firstPage(args));
      } else if (preload) {
        context.convexQueryClient.convexClient.prewarmQuery({
          query, args: base.page(args), extendSubscriptionFor: prefetchLifetime,
        });
      }
    },
  };
}

export const dashboardChapters = list(api.comicViews.dashboard, 12);
export const dashboardAudience = list(api.comicViews.audience, 256);
export const projects = list(api.comicProjects.listMine, 12);
export const studioProjects = list(api.comicProjects.studioList, 64);
export const studioSeries = list(api.comicSeries.studioList, 96);
export const studioChapters = list(api.comicSeries.studioChapters, 24);
export const studioDrafts = list(api.comicSeries.studioDrafts, 12);
export const ownSeries = list(api.comicSeries.listMine, 12);
export const notifications = list(api.comicNotifications.listMine, 20);
export const recentChapters = publicList(api.comicPublications.latestBySeries, 12);
export const recentSeries = { ...publicList(api.comicSeries.list, 12), allowSparsePages: true };
export const seriesTagCounts = list(api.comicSeries.tagCounts, 256);
export const seriesTagCombinations = publicList(api.comicSeries.tagCombinations, 256);
export const featuredSeries = { ...publicList(api.comicSeries.list, 3), allowSparsePages: true };
export const creatorRanking = publicList(api.comicCreators.ranking, 10);
export const seriesChapters = publicList(api.comicSeries.chapters, 12);
export const creatorSeries = publicList(api.comicSeries.listByCreator, 15);
