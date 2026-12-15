import { expect, test } from "bun:test";
import { RouterContextProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { act, cleanup, render, renderHook, within } from "@testing-library/react/pure";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { DiscoverSeriesCard } from "./discover-series-card";
import { useSeriesCatalog } from "./use-series-catalog";

const series = { _id: "mars", title: "Mars", cover: null, genre: "Science-fiction", likeCount: 1, chapterCount: 2, viewCount: 0 };

function withDom(run) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:3001/decouvrir?vue=series" });
  const previous = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document });
  try {
    run();
  } finally {
    cleanup();
    dom.window.close();
    Object.assign(globalThis, previous);
  }
}

test("les cartes présentent les compteurs sans genre en grille et en liste", () => {
  withDom(() => {
    const root = createRootRoute();
    const router = createRouter({
      routeTree: root.addChildren([createRoute({ path: "/series/$seriesId", getParentRoute: () => root })]),
      history: createMemoryHistory({ initialEntries: ["/decouvrir?vue=series"] }),
    });
    const card = (layout) => createElement(RouterContextProvider, { router }, createElement(DiscoverSeriesCard, { layout, series }));
    const { container, rerender } = render(card("grid"));
    const ui = within(container);
    for (const layout of ["grid", "list"]) {
      rerender(card(layout));
      expect(ui.getByRole("link", { name: /Mars.*0 vue, 1 mention J’aime, 2 chapitres/ }).getAttribute("href")).toBe("/series/mars");
      expect(ui.queryByText(series.genre)).toBeNull();
    }
  });
});

test("le tri porte sur tout le catalogue, garde les nouveautés à la une et réinitialise la pagination", () => {
  withDom(() => {
    const page = Array.from({ length: 12 }, (_, i) => ({ ...series, _id: String(i), title: `Épisode ${12 - i}` }));
    const first = { page, continueCursor: "suite", isDone: false };
    const last = { ...series, _id: "last", viewCount: undefined, likeCount: 4, chapterCount: 8 };
    const second = { page: [last], continueCursor: "", isDone: true };
    const detail = { viewCount: 23 };
    const requests = new Set();
    const client = {
      watchQuery(query, args) {
        const name = getFunctionName(query);
        const data = name === "comicSeries:get" ? detail : args.paginationOpts.cursor ? second : first;
        requests.add(name + "/" + (args.seriesId ?? args.paginationOpts.cursor));
        return { localQueryResult: () => data, onUpdate: () => () => {} };
      },
    };
    const { result, rerender } = renderHook((sort) => useSeriesCatalog(true, sort), {
      initialProps: "recentes",
      wrapper: ({ children }) => createElement(ConvexProvider, { client }, children),
    });
    const ids = () => result.current.results.map((entry) => entry._id);
    expect(result.current.results).toEqual(page);
    expect([...requests]).toEqual(["comicSeries:list/null"]);
    rerender("vues");
    expect(result.current.results[0]).toMatchObject({ _id: "last", viewCount: 23 });
    expect(result.current.featured).toEqual(page.slice(0, 3));
    expect(result.current.status).toBe("CanLoadMore");
    expect([...requests]).toEqual(["comicSeries:list/null", "comicSeries:list/suite", "comicSeries:get/last"]);
    act(() => result.current.loadMore());
    expect(ids()).toEqual(["last", ...page.map((entry) => entry._id)]);
    expect(result.current.status).toBe("Exhausted");
    for (const sort of ["suivies", "chapitres"]) {
      rerender(sort);
      expect(ids()).toHaveLength(12);
      expect(ids().slice(0, 3)).toEqual(["last", "0", "1"]);
    }
    rerender("anciennes");
    expect(ids().slice(0, 3)).toEqual(["last", "11", "10"]);
    rerender("titre");
    expect(ids().slice(0, 3)).toEqual(["11", "10", "9"]);
    rerender("recentes");
    expect(result.current.results).toEqual(page);
  });
});
