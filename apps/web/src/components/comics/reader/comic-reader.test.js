import { afterEach, beforeEach, expect, test } from "bun:test";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterContextProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, within } from "@testing-library/react/pure";
import { ConvexProvider } from "convex/react";
import { JSDOM } from "jsdom";
import { createElement, StrictMode } from "react";
import { ComicReader } from "./comic-reader";
import { SeriesReadLink } from "./series-read-link";

let dom;
let previous;

beforeEach(() => {
  dom = new JSDOM("<!doctype html><body><textarea></textarea><footer></footer></body>", {
    url: "https://trame.test/publications/test", pretendToBeVisual: true,
  });
  const globals = {
    window: dom.window, document: dom.window.document, Node: dom.window.Node,
    Element: dom.window.Element, HTMLElement: dom.window.HTMLElement,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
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

function renderWithRouter(children) {
  const root = createRootRoute();
  const routes = ["/", "/decouvrir", "/publications/$publicationId", "/series/$seriesId"];
  const router = createRouter({
    routeTree: root.addChildren(routes.map((path) => createRoute({ path, getParentRoute: () => root }))),
    history: createMemoryHistory({ initialEntries: ["/publications/test"] }),
  });
  return render(createElement(StrictMode, null, createElement(RouterContextProvider, { router },
    createElement(ConvexProvider, { client: {} }, children))));
}

function renderReader(pages, seriesId = "album", publicationId = "test") {
  const publication = {
    _id: publicationId, title: "L’envol", series: { _id: seriesId, title: "Ciel", chapter: 1 },
    pages, pageCount: pages.length, previousChapter: null, nextChapter: null, commentCount: 0,
  };
  const ui = renderWithRouter(createElement(ComicReader, { publication }));
  const view = ui.getByRole("region", { name: "Planches" });
  ui.getByRole("region", { name: "Lecteur de bande dessinée" }).getBoundingClientRect = () => ({ bottom: 800 });
  return {
    ...ui, view,
    images: () => within(view).queryAllByRole("img").map((image) => image.getAttribute("src")),
    click: (name) => fireEvent.click(ui.getByRole("button", { name })),
    key: (key, options) => fireEvent.keyDown(document.body, { key, ...options }),
  };
}

test("les flèches respectent les limites et la double page impaire, même en changeant de mode", () => {
  const { click, images, key } = renderReader(["1", "2", "3", "4", "5"]);
  key("ArrowLeft");
  expect(images()).toEqual(["1"]);
  key("ArrowRight");
  expect(images()).toEqual(["2"]);
  click("Double page");
  expect(images()).toEqual(["1", "2"]);
  key("ArrowRight");
  expect(images()).toEqual(["3", "4"]);
  key("ArrowRight");
  key("ArrowRight");
  expect(images()).toEqual(["5"]);
  key("ArrowLeft");
  click("Défilement");
  expect(images()).toEqual(["1", "2", "3", "4", "5"]);
  key("ArrowRight");
  click("Page entière");
  expect(images()).toEqual(["4"]);
  key("Home");
  expect(images()).toEqual(["1"]);
  key("End");
  expect(images()).toEqual(["5"]);
});

test("les champs, les raccourcis du navigateur et les gestes de zoom ne tournent pas les pages", () => {
  const { images, view, key } = renderReader(["1", "2", "3"]);
  fireEvent.keyDown(document.querySelector("textarea"), { key: "ArrowRight" });
  key("ArrowRight", { altKey: true });
  key("ArrowRight", { metaKey: true });
  const swipe = () => {
    fireEvent.touchStart(view, { touches: [{ clientX: 240, clientY: 10 }] });
    fireEvent.touchEnd(view, { touches: [], changedTouches: [{ clientX: 40, clientY: 15 }] });
  };
  key("+", { shiftKey: true });
  swipe();
  expect(images()).toEqual(["1"]);
  key("0");
  swipe();
  expect(images()).toEqual(["2"]);
});

test("le défilement libre met à jour la position et conserve la bonne planche en quittant ce mode", () => {
  const { click, view, images, key } = renderReader(["1", "2", "3", "4"]);
  click("Défilement");
  Object.defineProperties(view, { clientHeight: { value: 500 }, scrollHeight: { value: 3200 } });
  view.querySelectorAll("[data-page]").forEach((page, index) => {
    Object.defineProperties(page, { offsetTop: { value: 800 * index }, offsetHeight: { value: 800 } });
  });
  fireEvent.scroll(view, { target: { scrollTop: 1700 } });
  key("ArrowLeft");
  expect(view.scrollTop).toBe(800);
  click("Page entière");
  expect(images()).toEqual(["2"]);
});

test("une planche unique propose la pleine largeur et conserve la transcription en cas d’erreur", () => {
  const alt = "Le train traverse la forêt.";
  const { click, queryByRole, getByRole, getByText } = renderReader([{ src: "/page.webp", width: 900, height: 600, alt }]);
  expect(queryByRole("button", { name: "Double page" })).toBeNull();
  click("Pleine largeur");
  fireEvent.error(getByRole("img", { name: alt }));
  expect(getByText(alt)).toBeTruthy();
  expect(getByText("Page 1 indisponible.")).toBeTruthy();
});

test("le plein écran de secours conserve la page et libère la navigation à la sortie", () => {
  const { key, getByRole, images } = renderReader([null, "suite"]);
  const footer = document.querySelector("footer");
  key("f");
  expect(getByRole("button", { name: "Quitter le plein écran" })).toBeTruthy();
  expect(footer.inert).toBe(true);
  key("ArrowRight");
  key("Escape");
  expect(getByRole("button", { name: "Plein écran" })).toBeTruthy();
  expect(footer.inert).toBe(false);
  expect(images()).toEqual(["suite"]);
});

test("chaque série reprend au bon chapitre et conserve sa page même après une autre lecture", () => {
  const pages = ["1", "2", "3", "4"];
  const first = renderReader(pages, "album", "chapitre2");
  first.click("Double page");
  first.key("ArrowRight");
  first.unmount();

  const single = renderReader(["unique"], "autre");
  expect(single.images()).toEqual(["unique"]);
  single.unmount();

  const series = { _id: "album", chapterCount: 2 };
  const chapters = [1, 2].map((chapter) => ({ _id: `chapitre${chapter}`, series: { ...series, chapter }, pageCount: 4 }));
  const detail = renderWithRouter(createElement(SeriesReadLink, { series, chapters, hasMore: false }));
  const resume = detail.getByRole("link", { name: /Reprendre la lecture Chapitre 2 · Page 3 sur 4/ });
  expect(resume.getAttribute("href")).toBe("/publications/chapitre2");
  detail.unmount();

  const back = renderReader(pages, "album", "chapitre2");
  expect(back.images()).toEqual(["3", "4"]);
  back.unmount();

  const other = renderReader(pages, "album", "chapitre1");
  expect(other.images()).toEqual(["1", "2"]);
});

test("une fermeture immédiate conserve le zoom et la position précise dans la planche", () => {
  let height = 1000;
  Object.defineProperties(window.HTMLElement.prototype, {
    clientWidth: { get: () => 600 }, scrollWidth: { get: () => 900 },
    clientHeight: { get: () => 500 }, scrollHeight: { get: () => 3 * height },
    offsetHeight: { get: () => height }, offsetTop: { get() { return Number(this.dataset.page ?? 0) * height; } },
  });
  const pages = ["1", "2", "3"];
  const first = renderReader(pages);
  first.click("Défilement");
  first.click("Zoom avant");
  fireEvent.scroll(first.view, { target: { scrollTop: 1200, scrollLeft: 130 } });
  fireEvent.scroll(first.view, { target: { scrollTop: 1456, scrollLeft: 185 } });
  first.unmount();

  const back = renderReader(pages);
  expect(back.getByRole("button", { name: "Défilement" }).getAttribute("aria-pressed")).toBe("true");
  expect(back.getByRole("button", { name: "Réinitialiser le zoom" }).textContent).toBe("125 %");
  expect(back.view.scrollTop).toBe(1456);
  expect(back.view.scrollLeft).toBe(185);
  back.key("f");
  expect(back.view.scrollTop).toBe(1456);
  back.key("Escape");
  expect(back.view.scrollLeft).toBe(185);
  // Le navigateur recadre d'abord la planche quand la fenêtre rétrécit.
  height = 500;
  fireEvent.scroll(back.view, { target: { scrollTop: 1000 } });
  expect(back.view.scrollTop).toBe(728);
  back.click("Page entière");
  expect(back.images()).toEqual(["2"]);
});

test("une position périmée ou corrompue ne bloque pas la lecture", () => {
  const first = renderReader(["1", "2", "3"]);
  first.key("End");
  first.unmount();
  const shorter = renderReader(["1", "2"]);
  expect(shorter.images()).toEqual(["2"]);
  shorter.unmount();

  window.localStorage.setItem("trame:reading:series:album", "{");
  window.localStorage.setItem("trame:reading-mode", "inconnu");
  const fallback = renderReader(["1", "2"]);
  expect(fallback.images()).toEqual(["1"]);
  fallback.unmount();

  Object.defineProperty(window, "localStorage", { get() { throw new Error("Stockage indisponible"); } });
  const blocked = renderReader(["1", "2"]);
  blocked.click("Double page");
  expect(blocked.images()).toEqual(["1", "2"]);
});
