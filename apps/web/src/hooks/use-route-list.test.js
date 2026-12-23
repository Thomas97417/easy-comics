import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react/pure";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { projects, recentSeries } from "../lib/comic/route-lists";
import { useRouteList } from "./use-route-list";

function withList(run, list = projects) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>");
  const previous = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document });
  const active = new Map();
  const values = new Map();
  const cache = new QueryClient();
  const client = {
    watchQuery(query, args) {
      expect(getFunctionName(query)).toBe(getFunctionName(list.query));
      const key = JSON.stringify(args);
      return {
        onUpdate(callback) {
          active.set(key, callback);
          return () => active.delete(key);
        },
        localQueryResult() {
          const value = values.get(key);
          if (value instanceof Error) throw value;
          return value;
        },
        journal: () => undefined,
      };
    },
  };
  function update(args, value) {
    const key = JSON.stringify(args);
    values.set(key, value);
    act(() => active.get(key)?.());
  }
  try {
    const first = { paginationOpts: { cursor: null, numItems: 12 } };
    const data = { page: ["A"], continueCursor: "next", isDone: false };
    if (list === recentSeries) cache.setQueryData(list.firstPage({}).queryKey, data);
    else update(first, data);
    const hook = renderHook((args) => useRouteList(list, args), {
      initialProps: {},
      wrapper: ({ children }) => createElement(QueryClientProvider, { client: cache },
        createElement(ConvexProvider, { client }, children)),
    });
    run({ ...hook, first, update, subscriptions: () => Array.from(active.keys(), JSON.parse) });
  } finally {
    cleanup();
    cache.clear();
    dom.window.close();
    Object.assign(globalThis, previous);
  }
}

test("la première page du serveur reste visible jusqu’à la première mise à jour de Convex", () => {
  withList(({ result, first, update, subscriptions }) => {
    expect(result.current.results).toEqual(["A"]);
    expect(result.current.status).toBe("CanLoadMore");
    expect(subscriptions()).toEqual([first]);
    update(first, { page: [], isDone: true, continueCursor: "" });
    expect(result.current.results).toEqual([]);
    expect(result.current.status).toBe("Exhausted");
  }, recentSeries);
});

test("la première page en cache reste réactive pendant la pagination et les filtres repartent à zéro", () => {
  withList(({ result, rerender, first, update, subscriptions }) => {
    expect(result.current.results).toEqual(["A"]);
    expect(result.current.status).toBe("CanLoadMore");
    expect(subscriptions()).toEqual([first]);
    act(() => {
      result.current.loadMore();
      result.current.loadMore();
    });
    const second = { paginationOpts: { cursor: "next", numItems: 12 } };
    expect(subscriptions()).toEqual([first, second]);
    expect(result.current.status).toBe("LoadingMore");
    expect(result.current.results).toEqual(["A"]);
    update(second, { page: ["B"], isDone: true, continueCursor: "" });
    update(first, { page: ["A2"], isDone: false, continueCursor: "next" });
    expect(result.current.status).toBe("Exhausted");
    expect(result.current.results).toEqual(["A2", "B"]);
    rerender({ visibility: "private" });
    expect(subscriptions()).toEqual([{ visibility: "private", ...first }]);
    expect(result.current.results).toEqual([]);
    expect(result.current.status).toBe("LoadingFirstPage");
    rerender("skip");
    expect(subscriptions()).toEqual([]);
  });
});

test("un curseur invalide relance la pagination native de Convex", () => {
  withList(({ result, update, subscriptions }) => {
    act(() => result.current.loadMore());
    update(subscriptions()[1], new Error("InvalidCursor"));
    expect(result.current.status).toBe("LoadingFirstPage");
    const [reset] = subscriptions();
    expect(reset.paginationOpts.cursor).toBeNull();
    expect(reset.paginationOpts.id).toBeNumber();
    update(reset, { page: ["B"], isDone: true, continueCursor: "" });
    expect(result.current.results).toEqual(["B"]);
  });
});

test("un filtre sélectif garde sa page complète quand la division est facultative", () => {
  withList(({ result, rerender, update, subscriptions }) => {
    rerender({ minChapters: 50 });
    const [filtered] = subscriptions();
    update(filtered, {
      page: ["A", "B"], isDone: false, continueCursor: "next",
      pageStatus: "SplitRecommended", splitCursor: "middle",
    });
    expect(result.current.results).toEqual(["A", "B"]);
    expect(subscriptions()).toEqual([filtered]);
    act(() => result.current.loadMore());
    const second = { minChapters: 50, paginationOpts: { cursor: "next", numItems: 12 } };
    expect(subscriptions()).toEqual([filtered, second]);
    update(second, { page: ["C"], isDone: true, continueCursor: "" });
    expect(result.current.results).toEqual(["A", "B", "C"]);
  }, recentSeries);
});

test("une page partielle à diviser est confiée à la pagination native", () => {
  withList(({ result, first, update, subscriptions }) => {
    update(first, {
      page: ["incomplet"], isDone: false, continueCursor: "next",
      pageStatus: "SplitRequired", splitCursor: "middle",
    });
    expect(result.current.results).toEqual([]);
    const [reset] = subscriptions();
    expect(reset.paginationOpts.id).toBeNumber();
    update(reset, { page: ["A", "B"], isDone: true, continueCursor: "" });
    expect(result.current.results).toEqual(["A", "B"]);
  }, recentSeries);
});
