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

test("le bouton des chapitres est réservé aux webtoons avec plusieurs chapitres publiés", () => {
  const single = renderReader(["1"], "serie", "ep1", undefined, { webtoon: true });
  expect(single.queryByRole("button", { name: "Tous les chapitres" })).toBeNull();
  single.unmount();
  const comic = renderReader(["1", "2"], "serie", "ep1", undefined, { nextChapter: chapters[1] });
  expect(comic.queryByRole("button", { name: "Tous les chapitres" })).toBeNull();
  expect(comic.getByRole("group", { name: "Mode de lecture" })).toBeTruthy();
});
