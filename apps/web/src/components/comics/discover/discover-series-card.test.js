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

test("un changement de tri ne charge que la première page et conserve les nouveautés à la une", () => {
  withDom(() => {
    const page = Array.from({ length: 12 }, (_, i) => ({ ...series, _id: String(i) }));
    const first = { page, continueCursor: "suite", isDone: false };
    const featured = page.slice(0, 3);
    let latest;
    let onLatest;
    const top = { ...series, _id: "top", viewCount: 23 };
    const ranked = { ...first, page: [top, ...page.slice(0, 11)], continueCursor: "après-top" };
    const second = { page: [page[11]], continueCursor: "", isDone: true };
    const requests = new Set();
    const active = new Set();
    const client = {
      watchQuery(query, args) {
        expect(getFunctionName(query)).toBe("comicSeries:list");
        const { cursor, numItems } = args.paginationOpts;
        const key = [args.sort ?? "recentes", numItems, cursor ?? "début"].join("/");
        requests.add(key);
        const data = cursor ? second : args.sort ? ranked : first;
        return {
          localQueryResult: () => numItems === 3 ? latest : data,
          onUpdate: (callback) => {
            if (numItems === 3) onLatest = callback;
            active.add(key);
            return () => active.delete(key);
          },
        };
      },
    };
    const { result, rerender } = renderHook((sort) => useSeriesCatalog(true, sort), {
      initialProps: "recentes",
      wrapper: ({ children }) => createElement(ConvexProvider, { client }, children),
    });
    expect(result.current.results).toEqual(page);
    expect([...requests]).toEqual(["recentes/12/début"]);
    requests.clear();
    rerender("vues");
    expect(result.current.results).toEqual(ranked.page);
    expect(result.current.loadingFeatured).toBe(false);
    expect(result.current.featured).toEqual(featured);
    latest = { ...first, page: featured };
    act(() => onLatest());
    expect(result.current.status).toBe("CanLoadMore");
    expect(requests).toEqual(new Set(["vues/12/début", "recentes/3/début"]));
    act(() => result.current.loadMore());
    expect(requests.has("vues/12/après-top")).toBe(true);
    expect(result.current.results).toEqual([top, ...page]);
    expect(result.current.status).toBe("Exhausted");
    for (const sort of ["suivies", "chapitres", "anciennes", "titre"]) {
      rerender(sort);
      expect(active).toEqual(new Set([`${sort}/12/début`, "recentes/3/début"]));
      expect(result.current.results).toHaveLength(12);
      expect(result.current.featured).toEqual(featured);
      expect(result.current.status).toBe("CanLoadMore");
    }
    rerender("recentes");
    expect([...active]).toEqual(["recentes/12/début"]);
    expect(result.current.results).toEqual(page);
  });
});
