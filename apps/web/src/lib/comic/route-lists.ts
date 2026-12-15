import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { ConvexReactClient, PaginatedQueryArgs, PaginatedQueryReference } from "convex/react";
import type { FunctionArgs } from "convex/server";
import type { Value } from "convex/values";

export const prefetchLifetime = 45_000;

function list<Query extends PaginatedQueryReference>(query: Query, numItems: number) {
  function page(args: PaginatedQueryArgs<Query>, cursor: string | null = null) {
    return { ...args, paginationOpts: { cursor, numItems } } as FunctionArgs<Query> & Record<string, Value>;
  }
  return {
    query,
    numItems,
    page,
    prewarm(client: ConvexReactClient, args: PaginatedQueryArgs<Query>) {
      client.prewarmQuery({ query, args: page(args), extendSubscriptionFor: prefetchLifetime });
    },
  };
}

export type RouteList<Query extends PaginatedQueryReference> = ReturnType<typeof list<Query>>;

export const projects = list(api.comicProjects.listMine, 12);
export const ownSeries = list(api.comicSeries.listMine, 12);
export const notifications = list(api.comicNotifications.listMine, 20);
export const recentChapters = list(api.comicPublications.latestBySeries, 12);
export const recentSeries = list(api.comicSeries.list, 12);
export const creatorRanking = list(api.comicCreators.ranking, 10);
export const seriesChapters = list(api.comicSeries.chapters, 12);
export const creatorSeries = list(api.comicSeries.listByCreator, 15);
