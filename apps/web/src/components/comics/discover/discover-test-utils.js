import { createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { cleanup } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";

export function catalogRouter(search = "?vue=series") {
  const root = createRootRoute();
  const paths = ["/decouvrir", "/series/$seriesId", "/publications/$publicationId", "/createurs/$creatorId"];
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
