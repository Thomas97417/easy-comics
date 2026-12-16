import { expect, test } from "bun:test";
import { RouterContextProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { cleanup, render, within } from "@testing-library/react/pure";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { CreatorRanking } from "./creator-ranking";

test("le classement relie les profils, conserve les ex æquo et change de période", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:3001/decouvrir?vue=createurs" });
  const previous = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document });
  try {
    const root = createRootRoute();
    const routes = ["/decouvrir", "/createurs/$creatorId", "/series/$seriesId"];
    const router = createRouter({
      routeTree: root.addChildren(routes.map((path) => createRoute({ path, getParentRoute: () => root }))),
      history: createMemoryHistory({ initialEntries: ["/decouvrir?vue=createurs"] }),
    });
    const authors = [
      { _id: "a", name: "Anne", viewCount: 6, series: [{ _id: "s", title: "L’envol", cover: "/cover.webp" }] },
      { _id: "b", name: "Basile", viewCount: 6, series: [] },
      { _id: "c", name: "Camille", viewCount: 1, series: [] },
    ];
    const client = {
      watchQuery(query, args) {
        expect(getFunctionName(query)).toBe("comicCreators:ranking");
        const page = args.period === "week" ? authors : [{ ...authors[2], viewCount: 20 }, ...authors.slice(0, 2)];
        const result = { page, continueCursor: "", isDone: true };
        return { localQueryResult: () => result, onUpdate: () => () => {} };
      },
    };
    const ranking = (period) => createElement(RouterContextProvider, { router },
      createElement(ConvexProvider, { client }, createElement(CreatorRanking, { period })));
    const { container, rerender } = render(ranking("week"));
    const ui = within(container);
    const ranks = () => ui.getAllByRole("listitem").map((item) => item.value);
    await ui.findByText("N° 1 ex æquo");
    const tabs = within(ui.getByRole("navigation", { name: "Explorer le catalogue" }));
    expect(tabs.getByRole("link", { name: "Séries" }).getAttribute("href")).toBe("/decouvrir?vue=series");
    expect(ranks()).toEqual([1, 1, 3]);
    expect(ui.getByText("1 vue")).toBeTruthy();
    expect(ui.getByRole("link", { name: "Voir le profil" }).getAttribute("href")).toBe("/createurs/a");
    expect(ui.getByRole("link", { name: "Voir la série L’envol" }).getAttribute("href")).toBe("/series/s");
    expect(ui.getByRole("link", { name: "Depuis toujours" }).getAttribute("href")).toBe("/decouvrir?vue=createurs&periode=global");
    rerender(ranking("all"));
    await ui.findByText("20 vues");
    expect(ranks()).toEqual([1, 2, 2]);
    expect(ui.getByRole("link", { name: "Voir le profil" }).getAttribute("href")).toBe("/createurs/c");
  } finally {
    cleanup();
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
