import { expect, test } from "bun:test";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, within } from "@testing-library/react/pure";
import { ConvexProviderWithAuth } from "convex/react";
import { getFunctionName } from "convex/server";
import { createElement } from "react";
import { setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";
import { Route } from "@/routes/bibliotheque";
import { renderWithRouter } from "../reader/reader-test-utils";
import { SeriesHeader } from "../series/series-header";
import { LibraryReading } from "./library-cards";

setupProjectDom();

const series = { seriesId: "mars", title: "Mars", publicationId: "e2", chapter: 2, chapterCount: 3, cover: null };
const chapter = { ...series, chapterTitle: "Départ", date: 1000 };
const page = (page, continueCursor = "") => ({ page, isDone: !continueCursor, continueCursor });

function enterName(input, value) {
  input.focus();
  fireEvent.input(input, { target: { value } });
  fireEvent.keyUp(input, { key: value.at(-1) });
}

function client() {
  window.PointerEvent ??= window.MouseEvent;
  const writes = [];
  const listeners = new Set();
  let choices = { later: false, favorite: true, collections: [{ _id: "choix", name: "Sélection", selected: false }] };
  const queries = {
    "comicReading:get": () => null,
    "comicReading:list": ({ paginationOpts: { cursor } }) => cursor
      ? page([{ ...chapter, seriesId: "lune", publicationId: "l1", title: "Lune", webtoon: true, index: 1, pageCount: 5 }])
      : page([{ ...chapter, cover: "/mars.jpg", index: 3, pageCount: 5 }], "webtoon"),
    "comicLibrary:list": ({ shelf, paginationOpts }) => {
      if (shelf === "later" && !paginationOpts.cursor) return page([], "next");
      return page(shelf === "finished" ? [] : [{ ...series, resume: true }]);
    },
    "comicLibrary:unread": () => page([{ ...chapter, chapter: 3, publicationId: "e3", chapterTitle: "Arrivée" }]),
    "comicLibrary:history": () => page([chapter]),
    "comicCollections:list": () => choices,
  };
  return {
    writes,
    useAuth: () => ({ isLoading: false, isAuthenticated: true }),
    setAuth: (_, ready) => ready(true),
    clearAuth: () => {},
    watchQuery(ref, args) {
      const query = queries[getFunctionName(ref)];
      return {
        localQueryResult: () => query(args),
        onUpdate(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      };
    },
    async mutation(ref, args) {
      const fn = getFunctionName(ref);
      writes.push([fn, args]);
      if (fn === "comicCollections:setItem") choices = { ...choices, [args.shelf]: args.selected };
      if (fn === "comicCollections:create") {
        choices = { ...choices, collections: [...choices.collections, { _id: "new", name: args.name, selected: !!args.seriesId }] };
      }
      if (fn === "comicCollections:rename") choices = { ...choices, collections: [{ _id: args.collectionId, name: args.name }] };
      if (fn === "comicCollections:remove") choices = { ...choices, collections: [] };
      for (const listener of listeners) listener();
      return "new";
    },
  };
}

async function mount() {
  const root = createRootRoute();
  const route = Route.update({ id: "/bibliotheque", path: "/bibliotheque", getParentRoute: () => root });
  const reader = createRoute({ path: "/publications/$publicationId", getParentRoute: () => root });
  const router = createRouter({
    routeTree: root.addChildren([route, reader]),
    history: createMemoryHistory({ initialEntries: ["/bibliotheque"] }),
  });
  await router.load();
  const convex = client();
  const ui = render(createElement(ConvexProviderWithAuth, { client: convex, useAuth: convex.useAuth },
    createElement(RouterProvider, { router })));
  return { ui, router, writes: convex.writes };
}

test("la navigation conserve la rubrique dans l’URL et mène au bon chapitre même après une page vide", async () => {
  const { ui, router } = await mount();
  expect(ui.getByRole("link", { name: /Reprendre Mars, Chapitre 2 sur 3, Page 4/ }).getAttribute("href")).toBe("/publications/e2");
  const nav = within(ui.getByRole("navigation", { name: /Rubriques/ }));
  async function go(name) {
    await act(async () => fireEvent.click(nav.getByRole("link", { name })));
    expect(nav.getAllByRole("link", { current: "page" }).map(link => link.textContent)).toEqual([name]);
  }
  await go("À lire plus tard");
  expect(router.state.location.href).toBe("/bibliotheque?vue=plus-tard");
  expect((await ui.findByRole("link", { name: "Reprendre Mars, Chapitre 2" })).getAttribute("href")).toBe("/publications/e2");
  await go("Favoris");
  expect(ui.queryByText(/Reprendre/)).toBeNull();
  expect(ui.getByRole("heading", { name: "Mars" }).closest("a").getAttribute("href")).toBe("/publications/e2");
  fireEvent.click(ui.getByRole("button", { name: "Afficher en liste" }));
  expect(ui.getByRole("link", { name: /Mars 3 chapitres/ }).getAttribute("href")).toBe("/series/mars");
  expect(ui.getByRole("link", { name: /Reprendre · Ch. 2/ }).getAttribute("href")).toBe("/publications/e2");
  fireEvent.click(ui.getByRole("button", { name: "Afficher en grille" }));
  await go("Terminées");
  expect(ui.getByText("Aucune série terminée")).toBeTruthy();
  await go("Séries suivies");
  expect(ui.getByRole("link", { name: "Gérer les alertes" }).getAttribute("href")).toBe("/notifications?vue=series");
  await go("Nouveautés");
  expect(ui.getByRole("link", { name: /Chapitre 3 · Arrivée/ }).getAttribute("href")).toBe("/publications/e3");
  await go("Historique");
  expect(ui.getByRole("link", { name: /Chapitre 2 · Départ/ }).getAttribute("href")).toBe("/publications/e2");
  await go("Collections");
  await act(async () => fireEvent.click(ui.getByRole("link", { name: "Sélection" })));
  expect(router.state.location.href).toBe("/bibliotheque?vue=collections&collection=choix");
  await go("En cours");
});

test("en galerie, la couverture, le titre et le chapitre reprennent la lecture sans bouton distinct", async () => {
  const { ui, router } = await mount();
  const card = ui.getByRole("link", { name: /Reprendre Mars/ });
  expect(ui.queryByText(/Reprendre/)).toBeNull();
  expect(within(card).getByRole("heading", { name: "Mars" })).toBeTruthy();
  expect(within(card).getByText(/Départ/)).toBeTruthy();
  await act(async () => fireEvent.click(card.querySelector("img")));
  expect(router.state.location.href).toBe("/publications/e2");
});

test("la barre de la bibliothèque bascule en liste et trouve un webtoon sur la page suivante", async () => {
  const { ui } = await mount();
  const button = name => ui.getByRole("button", { name });
  expect(ui.getByRole("heading", { level: 1, name: "Ma bibliothèque" })).toBeTruthy();
  expect(button("Afficher en grille").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Afficher en liste"));
  expect(button("Afficher en liste").getAttribute("aria-pressed")).toBe("true");
  expect(ui.getByRole("link", { name: /Reprendre Mars/ }).getAttribute("href")).toBe("/publications/e2");
  fireEvent.click(button("Filtrer la bibliothèque"));
  fireEvent.click(await ui.findByRole("menuitemradio", { name: "Webtoon" }));
  expect((await ui.findByRole("link", { name: /Reprendre Lune/ })).getAttribute("href")).toBe("/publications/l1");
  expect(ui.queryByRole("link", { name: /Reprendre Mars/ })).toBeNull();
  fireEvent.click(button(/Effacer les filtres/));
  expect(ui.getByRole("link", { name: /Reprendre Mars/ })).toBeTruthy();
  expect(ui.getAllByRole("progressbar")).toHaveLength(2);
  fireEvent.click(button("Afficher en grille"));
  expect(ui.queryByRole("progressbar")).toBeNull();
  expect(ui.getByRole("link", { name: /Reprendre Lune/ })).toBeTruthy();
});

test("seule la liste affiche la progression du webtoon et le classement reste séparé de la reprise", () => {
  const item = { ...chapter, webtoon: true, chapter: 3, index: 0, pageCount: 10, cover: "/mars.jpg" };
  for (const list of [false, true]) {
    const ui = renderWithRouter(createElement(LibraryReading, { item, list }), client());
    const name = "Reprendre Mars, Chapitre 3 sur 3, Webtoon";
    const read = ui.getByRole("link", { name: list ? name + ", 66 % de la série" : name });
    expect(read.getAttribute("href")).toBe("/publications/e2");
    expect(read.textContent).toContain("Départ");
    expect(read.textContent).not.toContain("p. 1");
    if (list) {
      expect(within(read).getByRole("progressbar", { name: "Mars" }).position).toBeCloseTo(2 / 3);
    } else {
      expect(read.textContent).not.toContain("%");
      expect(within(read).queryByRole("progressbar")).toBeNull();
      expect(read.querySelector("img").className).not.toContain("group-hover:scale-");
    }
    expect(read.contains(ui.getByRole("button", { name: /Classer « Mars »/ }))).toBe(false);
    ui.unmount();
  }
});

test("en liste, la progression tient compte des planches zoomées et des webtoons sans total de chapitres", () => {
  const zoom = { ...chapter, index: 0, pageCount: 1, pageOffset: 0.25, chapterCount: 2 };
  const pages = renderWithRouter(createElement(LibraryReading, { item: zoom, list: true }), client());
  expect(pages.getByRole("progressbar").position).toBe(0.625);
  expect(pages.getByRole("link", { name: /62 % de la série/ })).toBeTruthy();
  pages.unmount();
  const webtoon = { ...chapter, index: 1, pageCount: 6, pageOffset: 0.5, chapterCount: null, webtoon: true };
  const scroll = renderWithRouter(createElement(LibraryReading, { item: webtoon, list: true }), client());
  expect(scroll.getByRole("progressbar").position).toBe(0.25);
  expect(scroll.getByRole("link", { name: /25 % du chapitre/ })).toBeTruthy();
});

test("la galerie annonce les nouveaux chapitres et la liste conserve la progression acquise", () => {
  const item = { ...chapter, isNewChapter: true, completedThrough: 1, index: 0, pageCount: 6 };
  const ui = renderWithRouter(createElement(LibraryReading, { item, list: false }), client());
  expect(ui.getByRole("link", { name: /Lire la suite de Mars, Nouveau chapitre/ }).textContent).toContain("Nouveau");
  expect(ui.queryByRole("progressbar")).toBeNull();
  ui.unmount();
  const list = renderWithRouter(createElement(LibraryReading, { item, list: true }), client());
  expect(list.getByRole("progressbar", { name: "Mars" }).position).toBeCloseTo(1 / 3);
});

test("la fiche distingue les deux réactions et classe une série dans une nouvelle collection", async () => {
  const convex = client();
  const ui = renderWithRouter(createElement(SeriesHeader, {
    series: { ...series, _id: "mars", likeCount: 4, viewCount: 5, viewer: { liked: true, followedSeries: false } },
    chapters: [], hasMore: false,
  }), convex);
  await act(async () => fireEvent.click(ui.getByRole("button", { name: "J’aime 4", pressed: true })));
  await act(async () => fireEvent.click(ui.getByRole("button", { name: "Suivre", pressed: false })));
  fireEvent.click(ui.getByRole("button", { name: /ma bibliothèque/ }));
  const dialog = within(await ui.findByRole("dialog", { name: "Ma bibliothèque" }));
  await act(async () => fireEvent.click(dialog.getByRole("checkbox", { name: "Favoris", checked: true })));
  expect(dialog.getByRole("checkbox", { name: "Favoris", checked: false })).toBeTruthy();
  await act(async () => fireEvent.click(dialog.getByRole("checkbox", { name: "À lire plus tard" })));
  await act(async () => fireEvent.click(dialog.getByRole("checkbox", { name: "Sélection" })));
  enterName(dialog.getByRole("textbox"), "Vacances");
  await act(async () => fireEvent.click(dialog.getByRole("button", { name: "Créer et ajouter" })));
  expect(dialog.getByRole("checkbox", { name: "Vacances", checked: true })).toBeTruthy();
  expect(convex.writes).toEqual([
    ["comicInteractions:likeSeries", { seriesId: "mars", liked: false }],
    ["comicInteractions:followSeries", { seriesId: "mars", following: true }],
    ["comicCollections:setItem", { seriesId: "mars", shelf: "favorite", selected: false }],
    ["comicCollections:setItem", { seriesId: "mars", shelf: "later", selected: true }],
    ["comicCollections:setItem", { seriesId: "mars", shelf: "choix", selected: true }],
    ["comicCollections:create", { seriesId: "mars", name: "Vacances" }],
  ]);
});

test("créer et renommer une collection puis confirmer sa suppression", async () => {
  const { ui, router, writes } = await mount();
  const button = name => ui.getByRole("button", { name });
  fireEvent.click(button("Nouvelle collection"));
  enterName(await ui.findByRole("textbox"), "Essais");
  await act(async () => fireEvent.click(button("Créer")));
  expect(router.state.location.href).toBe("/bibliotheque?vue=collections&collection=new");
  fireEvent.click(button("Renommer"));
  const form = within(await ui.findByRole("dialog", { name: "Renommer la collection" }));
  expect(form.getByRole("textbox").value).toBe("Essais");
  enterName(form.getByRole("textbox"), "Souvenirs");
  await act(async () => fireEvent.click(form.getByRole("button", { name: "Renommer" })));
  expect(ui.getByRole("heading", { name: "Souvenirs" })).toBeTruthy();
  fireEvent.click(button("Supprimer la collection"));
  const confirm = within(await ui.findByRole("alertdialog"));
  expect(writes).toHaveLength(2);
  await act(async () => fireEvent.click(confirm.getByRole("button", { name: "Supprimer" })));
  expect(router.state.location.href).toBe("/bibliotheque?vue=collections");
  expect(writes.at(-1)).toEqual(["comicCollections:remove", { collectionId: "new" }]);
});
