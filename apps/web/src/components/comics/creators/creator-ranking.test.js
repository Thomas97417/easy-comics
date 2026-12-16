import { afterEach, beforeEach, expect, test } from "bun:test";
import { RouterContextProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { cleanup, fireEvent, render, within } from "@testing-library/react/pure";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { DiscoverCatalog } from "../discover/discover-catalog";

let dom, previous;
beforeEach(() => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:3001/decouvrir?vue=createurs" });
  previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement });
  const motion = Object.assign(new dom.window.EventTarget(), { matches: true });
  dom.window.matchMedia = () => motion;
});

afterEach(() => {
  cleanup();
  dom.window.close();
  Object.assign(globalThis, previous);
});

const authors = [
  { _id: "a", name: "Anne", viewCount: 6, series: [{ _id: "s", title: "L’envol", cover: "/cover.webp" }] },
  { _id: "b", name: "Basile", viewCount: 6, series: [] },
  { _id: "c", name: "Camille", viewCount: 1, series: [] },
];

function renderRanking(week, all) {
  const root = createRootRoute();
  const routes = ["/decouvrir", "/createurs/$creatorId", "/series/$seriesId"];
  const router = createRouter({
    routeTree: root.addChildren(routes.map((path) => createRoute({ path, getParentRoute: () => root }))),
    history: createMemoryHistory({ initialEntries: ["/decouvrir?vue=createurs"] }),
  });
  const client = {
    watchQuery(query, args) {
      expect(getFunctionName(query)).toBe("comicCreators:ranking");
      const result = { page: args.period === "week" ? week : all, continueCursor: "", isDone: true };
      return { localQueryResult: () => result, onUpdate: () => () => {} };
    },
  };
  const ranking = (period) => createElement(RouterContextProvider, { router },
    createElement(ConvexProvider, { client }, createElement(DiscoverCatalog, {
      creatorPeriod: period, series: false, tags: [], layout: "grid", onLayoutChange: () => {},
    })));
  const { container, rerender } = render(ranking("week"));
  const ui = within(container);
  const ladder = within(ui.getByRole("region", { name: "Classement des créateurs" }));
  return { ui, ladder, changePeriod: (period) => rerender(ranking(period)) };
}

test("les créateurs à la une restent ceux de la semaine quand le classement change de période", () => {
  const { ui, ladder, changePeriod } = renderRanking(authors, [{ ...authors[2], viewCount: 20 }, ...authors.slice(0, 2)]);
  const hero = within(ui.getByRole("region", { name: "Créateurs à la une" }));
  const ranks = () => ladder.getAllByRole("listitem").map((item) => item.value);
  const cover = hero.getByAltText("Couverture de « L’envol »");
  Object.defineProperties(cover, { naturalWidth: { value: 600 }, naturalHeight: { value: 800 } });
  fireEvent.load(cover);
  expect(hero.getByRole("heading", { name: "Anne" })).toBeTruthy();
  expect(hero.getByRole("link", { name: "Voir la série L’envol" }).getAttribute("href")).toBe("/series/s");
  expect(hero.getByRole("link", { name: "Voir le profil" }).getAttribute("href")).toBe("/createurs/a");
  const tabs = within(ui.getByRole("navigation", { name: "Explorer le catalogue" }));
  expect(tabs.getByRole("link", { name: "Séries" }).getAttribute("href")).toBe("/decouvrir?vue=series");
  expect(ranks()).toEqual([1, 1, 3]);
  expect(ladder.getByText("1 vue")).toBeTruthy();
  expect(ladder.getAllByRole("listitem")[0].querySelector("a").getAttribute("href")).toBe("/createurs/a");
  expect(ui.getByRole("link", { name: "Depuis toujours" }).getAttribute("href")).toBe("/decouvrir?vue=createurs&periode=global");

  changePeriod("all");
  expect(ladder.getByText("20 vues")).toBeTruthy();
  expect(ranks()).toEqual([1, 2, 2]);
  expect(ladder.getAllByRole("listitem")[0].querySelector("a").getAttribute("href")).toBe("/createurs/c");
  expect(hero.getByRole("link", { name: "Voir le profil" }).getAttribute("href")).toBe("/createurs/a");
  fireEvent.click(hero.getByRole("button", { name: "Créateur suivant" }));
  const slide = within(hero.getByRole("group", { name: "2 sur 3" }));
  expect(slide.getByRole("heading", { name: "Basile" })).toBeTruthy();
  expect(slide.getByText("N° 1 ex æquo")).toBeTruthy();
  expect(slide.getByText("6 vues en 7 jours")).toBeTruthy();
  expect(slide.getByRole("link", { name: "Voir le profil" }).getAttribute("href")).toBe("/createurs/b");
});

test("le carrousel et le classement partagent la photo du profil et gardent son initiale en cas d’erreur", () => {
  const author = { ...authors[0], avatar: "/anne.webp", bio: "Illustratrice" };
  const { ui, ladder } = renderRanking([author], []);
  const hero = within(ui.getByRole("region", { name: "Créateurs à la une" }));
  for (const section of [hero, ladder]) {
    const heading = section.getByRole("heading", { name: author.name });
    const photo = section.getAllByAltText("").find((image) => image.getAttribute("src") === author.avatar);
    expect(photo).toBeTruthy();
    fireEvent.error(photo);
    expect(section.getByText("A")).toBeTruthy();
    expect(heading.textContent).toBe(author.name);
  }
  expect(hero.getByText(author.bio)).toBeTruthy();
  const work = hero.getByRole("link", { name: "L’envol" });
  expect(work.getAttribute("href")).toBe("/series/s");
  expect(work.querySelector("img").getAttribute("src")).toBe("/cover.webp");
});

test("sans vues récentes, le carrousel indique le total et le classement hebdomadaire reste vide", () => {
  const { ui, ladder } = renderRanking([], [{ ...authors[2], viewCount: 20, bio: "Autrice de BD" }]);
  const hero = within(ui.getByRole("region", { name: "Créateurs à la une" }));
  expect(hero.getByText("20 vues au total")).toBeTruthy();
  expect(hero.getByText("Autrice de BD")).toBeTruthy();
  expect(hero.queryByRole("button")).toBeNull();
  expect(ladder.getByText("Aucune vue ces sept derniers jours")).toBeTruthy();
  expect(ladder.queryByRole("list")).toBeNull();
});

test("sans aucun créateur classé, les onglets restent disponibles sans carrousel vide", () => {
  const { ui } = renderRanking([], []);
  expect(ui.queryByRole("region", { name: "Créateurs à la une" })).toBeNull();
  expect(ui.getByRole("navigation", { name: "Explorer le catalogue" })).toBeTruthy();
});
