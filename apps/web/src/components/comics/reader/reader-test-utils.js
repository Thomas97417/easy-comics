import { afterEach, beforeEach } from "bun:test";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterContextProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, within } from "@testing-library/react/pure";
import { ConvexProviderWithAuth } from "convex/react";
import { JSDOM } from "jsdom";
import { createElement, StrictMode } from "react";
import { ComicReader } from "./comic-reader";

export function setupReaderTests() {
  let dom;
  let previous;

  beforeEach(() => {
    dom = new JSDOM("<!doctype html><body><textarea></textarea><footer></footer></body>", {
      url: "https://trame.test/publications/test", pretendToBeVisual: true,
    });
    // Le changement de compte recrée la section du chapitre.
    const element = dom.window.HTMLElement.prototype;
    const bounds = element.getBoundingClientRect;
    element.getBoundingClientRect = function () {
      return this.getAttribute("aria-label") === "Lecteur de bande dessinée" ? { bottom: 800 } : bounds.call(this);
    };
    const globals = {
      window: dom.window, document: dom.window.document, Node: dom.window.Node,
      Element: dom.window.Element, HTMLElement: dom.window.HTMLElement,
      getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
      requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
      cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
      MutationObserver: dom.window.MutationObserver,
      ResizeObserver: class { observe() {} disconnect() {} },
    };
    previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
    Object.assign(globalThis, globals);
  });

  afterEach(() => {
    cleanup();
    dom.window.close();
    Object.assign(globalThis, previous);
  });
}

export function renderWithRouter(children, client = {}) {
  const root = createRootRoute();
  const routes = ["/", "/decouvrir", "/tags/$slug", "/publications/$publicationId", "/series/$seriesId", "/createurs/$creatorId"];
  const router = createRouter({
    routeTree: root.addChildren(routes.map((path) => createRoute({ path, getParentRoute: () => root }))),
    history: createMemoryHistory({ initialEntries: ["/publications/test"] }),
  });
  const useAuth = client.useAuth ?? (() => ({ isAuthenticated: false, isLoading: false }));
  return render(createElement(StrictMode, null, createElement(RouterContextProvider, { router },
    createElement(ConvexProviderWithAuth, { client, useAuth }, children))));
}

export function renderReader(pages, seriesId = "album", publicationId = "test", client, { chapter = 1, nextChapter = null, previousChapter = null, webtoon, readingDirection, firstPageAlone, children } = {}) {
  const publication = {
    _id: publicationId, title: "L’envol", series: { _id: seriesId, title: "Ciel", chapter },
    creator: { _id: "auteur", name: "Vince" },
    webtoon, readingDirection, firstPageAlone, pages, pageCount: pages.length, previousChapter, nextChapter, commentCount: 0,
  };
  const ui = renderWithRouter(createElement(ComicReader, { publication }, children), client);
  const viewport = () => ui.getByRole("region", { name: webtoon ? "Chapitre" : "Planches" });
  return {
    ...ui, get view() { return viewport(); },
    images: () => within(viewport()).queryAllByRole("img").map((image) => image.getAttribute("src")),
    click: (name) => fireEvent.click(ui.getByRole("button", { name })),
    key: (key, options) => fireEvent.keyDown(document.body, { key, ...options }),
  };
}
