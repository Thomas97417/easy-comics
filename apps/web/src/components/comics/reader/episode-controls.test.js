import { expect, spyOn, test } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { act, fireEvent, within } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { createElement, useLayoutEffect } from "react";
import { EpisodeEnd } from "./episode-controls";
import { renderReader, renderWithRouter, setupReaderTests } from "./reader-test-utils";

setupReaderTests();

const chapters = [1, 3, 4].map((chapter) => ({
  _id: `ep${chapter}`, title: `Épisode ${chapter}`, series: { _id: "serie", title: "L’envol", chapter },
}));

function renderEnd(index, client, openChapter) {
  const publication = {
    ...chapters[index], commentCount: 0,
    previousChapter: chapters[index - 1] ?? null, nextChapter: chapters[index + 1] ?? null,
  };
  return renderWithRouter(createElement(EpisodeEnd, { publication, openChapter }), client);
}

test("les flèches ouvrent le début du chapitre public voisin et disparaissent aux extrémités", () => {
  const first = renderEnd(0);
  expect(first.queryByRole("button", { name: "Chapitre précédent" })).toBeNull();
  first.unmount();

  const opened = [];
  const middle = renderEnd(1, {}, (...args) => opened.push(args));
  fireEvent.click(middle.getByRole("button", { name: "Chapitre précédent" }));
  fireEvent.click(middle.getByRole("button", { name: "Lire le chapitre suivant" }));
  expect(opened).toEqual([["ep1", false], ["ep4", false]]);
  middle.unmount();

  const last = renderEnd(2);
  expect(last.queryByRole("button", { name: "Lire le chapitre suivant" })).toBeNull();
  expect(last.getByText("Dernier chapitre disponible")).toBeTruthy();
  expect(last.getByRole("button", { name: "Tous les chapitres" })).toBeTruthy();
});

test("l’en-tête ouvre la liste à la demande avec le chapitre actuel et les liens vers la suite", async () => {
  using layout = spyOn(effects, "useIsoLayoutEffect").mockImplementation(useLayoutEffect);
  const cursors = new Set();
  const ui = renderReader(["1", "2"], "serie", "ep3", {
    watchQuery(query, { seriesId, paginationOpts: { cursor } }) {
      expect(getFunctionName(query)).toBe("comicSeries:chapters");
      expect(seriesId).toBe("serie");
      cursors.add(cursor);
      const result = { page: cursor ? chapters.slice(2) : chapters.slice(0, 2), isDone: !!cursor, continueCursor: "suite" };
      return { localQueryResult: () => result, onUpdate: () => () => {} };
    },
  }, { webtoon: true, chapter: 3, nextChapter: chapters[2] });
  expect(cursors.size).toBe(0);
  const header = within(ui.container.querySelector("header"));
  fireEvent.click(header.getByRole("button", { name: "Tous les chapitres" }));
  const dialog = await ui.findByRole("dialog", { name: "Tous les chapitres" });
  const list = within(dialog);
  expect((await list.findByRole("link", { name: /Chapitre 1/ })).getAttribute("href")).toBe("/publications/ep1");
  expect(dialog.querySelector('[aria-current="page"]').textContent).toContain("Chapitre 3");
  fireEvent.click(list.getByRole("button", { name: "Afficher la suite" }));
  expect((await list.findByRole("link", { name: /Chapitre 4/ })).getAttribute("href")).toBe("/publications/ep4");
  expect(list.queryByRole("button", { name: "Afficher la suite" })).toBeNull();
  await act(async () => ui.unmount());
});

test("les séries de BD conservent leurs modes de lecture à côté de la liste des chapitres", () => {
  const single = renderReader(["1"], "serie", "ep1", undefined, { webtoon: true });
  expect(single.queryByRole("button", { name: "Tous les chapitres" })).toBeNull();
  single.unmount();
  const comic = renderReader(["1", "2"], "serie", "ep1", undefined, { nextChapter: chapters[1] });
  expect(comic.getByRole("button", { name: "Tous les chapitres" })).toBeTruthy();
  expect(comic.getByRole("group", { name: "Mode de lecture" })).toBeTruthy();
});

for (const mode of ["Page entière", "Double page"]) {
  test(`${mode} affiche les actions après la dernière planche et permet de relire la BD`, () => {
    const comic = renderReader(["1", "2", "3", "4"], "serie", "ep1", undefined, { nextChapter: chapters[1] });
    const end = () => comic.container.querySelector("#fin-du-chapitre");
    comic.click(mode);
    expect(end()).toBeNull();
    expect(comic.getByRole("link", { name: "Détails du chapitre" }).hash).toBe("#publication");
    comic.key("End");
    expect(comic.getByRole("link", { name: "Fin du chapitre" }).hash).toBe("#fin-du-chapitre");
    expect(comic.view.contains(end())).toBe(false);
    expect(within(end()).getByRole("button", { name: "Lire le chapitre suivant" })).toBeTruthy();
    comic.click("Zoom avant");
    expect(comic.view.contains(end())).toBe(true);
    comic.click("Relire le chapitre");
    expect(comic.images()[0]).toBe("1");
    expect(end()).toBeNull();
    expect(document.activeElement).toBe(comic.view);
  });
}
