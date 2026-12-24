import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterContextProvider } from "@tanstack/react-router";
import { cleanup } from "@testing-library/react/pure";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { JSDOM } from "jsdom";
import { createElement } from "react";

export function watchTagCounts(counts = {}) {
  return watchTagPage(Object.entries(counts).map(([tag, count]) => ({ tag, count })));
}

export function watchTagPage(page = [], continueCursor = "") {
  const result = { page, continueCursor, isDone: !continueCursor };
  return { localQueryResult: () => result, onUpdate: () => () => {} };
}

export function withTagCombinations(children, read) {
  const client = {
    watchQuery(query, args) {
      if (getFunctionName(query) !== "comicSeries:tagCombinations") throw new Error(getFunctionName(query));
      return read(args);
    },
  };
  return createElement(RouterContextProvider, { router: catalogRouter() },
    createElement(ConvexProvider, { client }, children));
}

export function catalogRouter(search = "?vue=series") {
  const root = createRootRoute();
  const paths = ["/decouvrir", "/tags", "/series/$seriesId", "/publications/$publicationId", "/createurs/$creatorId"];
  return createRouter({
    routeTree: root.addChildren(paths.map((path) => createRoute({ path, getParentRoute: () => root }))),
    history: createMemoryHistory({ initialEntries: [`/decouvrir${search}`] }),
  });
}

export function withDom(run) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:3001/decouvrir?vue=series" });
  const previous = {
    window: globalThis.window, document: globalThis.document,
    HTMLElement: globalThis.HTMLElement, ResizeObserver: globalThis.ResizeObserver,
  };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement });
  try {
    run();
  } finally {
    cleanup();
    dom.window.close();
    Object.assign(globalThis, previous);
  }
}
