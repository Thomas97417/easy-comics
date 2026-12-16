import { afterEach, beforeEach, expect, test } from "bun:test";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterContextProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { OwnedSeriesCard } from "./series-card";

let dom, previous;
beforeEach(() => {
  dom = new JSDOM("<!doctype html><body></body>", { url: "https://trame.test/mes-creations" });
  previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement });
});

afterEach(() => {
  cleanup();
  dom.window.close();
  Object.assign(globalThis, previous);
});

function renderSeries(series, onEdit) {
  const root = createRootRoute();
  const paths = ["/mes-creations", "/series/$seriesId", "/atelier"];
  const router = createRouter({
    routeTree: root.addChildren(paths.map((path) => createRoute({ path, getParentRoute: () => root }))),
    history: createMemoryHistory({ initialEntries: ["/mes-creations"] }),
  });
  const { container } = render(createElement(RouterContextProvider, { router },
    createElement(OwnedSeriesCard, { series, onEdit })));
  return { router, ui: within(container) };
}

test("les tags de la série sont distincts du bouton de modification et du lien public", () => {
  const series = { _id: "mars", title: "Mars", chapterCount: 2, publishedChapterCount: 1, tags: ["Science-fiction", "Aventure"] };
  let edited;
  const { ui } = renderSeries(series, (value) => { edited = value; });
  expect(ui.getByRole("link", { name: "Mars" }).getAttribute("href")).toBe("/series/mars");
  expect(ui.getByText("2 chapitres")).toBeTruthy();
  for (const tag of series.tags) expect(ui.getByText(tag).closest("a,button")).toBeNull();
  fireEvent.click(ui.getByRole("button", { name: "Modifier la série Mars" }));
  expect(edited).toBe(series);
});

test("le premier chapitre ouvre un brouillon au format de la série sans lien vers une page encore privée", async () => {
  const { router, ui } = renderSeries({ _id: "lune", title: "Lune", chapterCount: 0, publishedChapterCount: 0, webtoon: true });
  expect(ui.queryByRole("link")).toBeNull();
  const button = ui.getByRole("button", { name: /Nouveau chapitre.*Lune.*chapitre 1/ });
  await act(async () => { fireEvent.click(button); });
  expect(router.state.location.pathname).toBe("/atelier");
  expect(router.state.location.search).toMatchObject({ serie: "lune", webtoon: true, brouillon: expect.any(String) });
});
