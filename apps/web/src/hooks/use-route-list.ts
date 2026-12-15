import {
  usePaginatedQuery, useQueries, type PaginatedQueryArgs, type PaginatedQueryItem,
  type PaginatedQueryReference, type PaginationStatus, type RequestForQueries,
} from "convex/react";
import { getFunctionName, type PaginationResult } from "convex/server";
import { convexToJson, ConvexError, type Value } from "convex/values";
import { useState } from "react";
import type { RouteList } from "@/lib/comic/route-lists";

type State = { key: string; requests: RequestForQueries; restart?: boolean };

function invalidCursor(error: Error) {
  return error.message.includes("InvalidCursor") || (error instanceof ConvexError &&
    typeof error.data === "object" && error.data?.paginationError === "InvalidCursor");
}

// usePaginatedQuery attribue un identifiant unique à chaque montage. Garder les mêmes
// arguments que le survol permet à Convex de reprendre directement la première page.
export function useRouteList<Query extends PaginatedQueryReference>(
  list: RouteList<Query>, args: PaginatedQueryArgs<Query> | "skip",
) {
  type Item = PaginatedQueryItem<Query>;
  const key = JSON.stringify([getFunctionName(list.query), list.numItems, convexToJson(args as Value)]);
  function initialState(): State {
    const requests: RequestForQueries = {};
    if (args !== "skip") requests[0] = { query: list.query, args: list.page(args) };
    return { key, requests };
  }

  const [state, setState] = useState(initialState);
  const current = state.key === key ? state : initialState();
  if (current !== state) setState(current);

  const pages = useQueries(current.requests);
  // Laisser Convex reconstruire les plages si un curseur expire ou si une page doit être divisée.
  const recovery = usePaginatedQuery(list.query, current.restart ? args : "skip", { initialNumItems: list.numItems });
  if (current.restart) return { ...recovery, loadMore: () => recovery.loadMore(list.numItems) };

  const results: Item[] = [];
  const count = Object.keys(current.requests).length;
  let last: PaginationResult<Item> | undefined;
  for (let index = 0; index < count; index++) {
    const page: PaginationResult<Item> | Error | undefined = pages[index];
    if (page instanceof Error && !invalidCursor(page)) throw page;
    if (page instanceof Error || (page?.splitCursor && (page.pageStatus || page.page.length > list.numItems * 2))) {
      setState({ key, requests: {}, restart: true });
      break;
    }
    last = page;
    if (!page) break;
    results.push(...page.page);
  }

  const status: PaginationStatus = last ? (last.isDone ? "Exhausted" : "CanLoadMore")
    : count > 1 ? "LoadingMore" : "LoadingFirstPage";
  function loadMore() {
    if (!last || last.isDone || args === "skip") return;
    const next = { query: list.query, args: list.page(args, last.continueCursor) };
    setState((previous) => previous === current
      ? { key, requests: { ...current.requests, [count]: next } }
      : previous);
  }
  return { results, status, loadMore };
}
