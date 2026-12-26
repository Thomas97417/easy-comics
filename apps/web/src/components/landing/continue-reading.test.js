import { expect, test } from "bun:test";
import { act, fireEvent } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { createElement } from "react";
import { seriesProgressKey } from "@/lib/comic/reading-progress";
import { renderReader, renderWithRouter, setupReaderTests } from "../comics/reader/reader-test-utils";
import { ContinueReading } from "./continue-reading";

setupReaderTests();

function chapter(id) {
  return {
    seriesId: id, title: `Série ${id}`, cover: `/${id}.jpg`, publicationId: `ch-${id}`,
    chapterTitle: "Le début", chapter: 2, chapterCount: 4, pageCount: 6,
  };
}

function readingLinks(ui) {
  return ui.getAllByRole("link", { name: /^(Reprendre|Lire la suite)/ }).map(link => link.getAttribute("href"));
}

function bookmark(id, updatedAt, index = 2) {
  window.localStorage.setItem(seriesProgressKey(id), JSON.stringify({
    publicationId: `ch-${id}`, index, mode: "page", x: 0.5, y: 0, zoom: 100, updatedAt,
  }));
}

function guestClient() {
  const cache = new Map();
  return {
    watchQuery(query, args) {
      expect(getFunctionName(query)).toBe("comicReading:chapters");
      expect(Object.keys(args)).toEqual(["publicationIds", "includeNext"]);
      const key = JSON.stringify(args);
      if (!cache.has(key)) {
        cache.set(key, args.publicationIds.filter((id) => !id.startsWith("ch-privé")).map((id) => chapter(id.slice(3))));
      }
      return { localQueryResult: () => cache.get(key), onUpdate: () => () => {} };
    },
  };
}

test("les marque-pages invités, même anciens, reprennent la bonne page et suivent les autres onglets", () => {
  bookmark("A", undefined, 99);
  bookmark("B", 200);
  bookmark("C", 100);
  bookmark("privé", 300);
  window.localStorage.setItem(seriesProgressKey("cassé"), "{");
  const ui = renderWithRouter(createElement(ContinueReading), guestClient());
  expect(readingLinks(ui)).toEqual(["/publications/ch-B", "/publications/ch-C"]);
  const resume = ui.getByRole("link", { name: "Reprendre Série B, Chapitre 2 sur 4, Page 3 sur 6" });
  expect(resume.textContent).toContain("Ch. 2/4 · p. 3 · Le début");
  expect(resume.textContent).not.toContain("Reprendre");
  expect(resume.querySelector("img").className).not.toContain("group-hover:scale-");
  expect(ui.queryByRole("progressbar")).toBeNull();
  const classify = ui.getByRole("link", { name: /Classer « Série B »/ });
  expect(classify.getAttribute("href")).toStartWith("/sign-in?");
  expect(resume.contains(classify)).toBe(false);
  fireEvent.click(ui.getByRole("button", { name: "Voir plus" }));
  expect(ui.getByRole("link", { name: /Série A, Chapitre 2 sur 4, Page 6 sur 6/ })).toBeTruthy();
  fireEvent.click(ui.getByRole("button", { name: "Réduire" }));
  bookmark("A", 500);
  fireEvent(window, new window.StorageEvent("storage", { key: seriesProgressKey("A") }));
  expect(readingLinks(ui)).toEqual(["/publications/ch-A", "/publications/ch-B"]);
  ui.unmount();
  const reader = renderReader(["1", "2", "3", "4", "5", "6"], "B", "ch-B");
  expect(reader.images()).toEqual(["3"]);
});

test("les marque-pages invités antérieurs reconnaissent une fin en pleine page et les parutions ultérieures", () => {
  bookmark("A", 500, 5);
  bookmark("B", 400, 5);
  bookmark("C", 300, 5);
  const next = (id, publishedAt) => ({ ...chapter(id), publishedAt, chapter: 3, publicationId: "suite-" + id });
  const result = [chapter("A"), { ...chapter("B"), next: next("B", 600) }, { ...chapter("C"), next: next("C", 200) }];
  const ui = renderWithRouter(createElement(ContinueReading), {
    watchQuery: () => ({ localQueryResult: () => result, onUpdate: () => () => {} }),
  });
  expect(ui.queryByText("Série A")).toBeNull();
  expect(ui.getByRole("link", { name: /Série B, Nouveau chapitre/ }).getAttribute("href")).toBe("/publications/suite-B");
  expect(ui.getByRole("link", { name: /Série C, Chapitre 3 sur 4, Page 1 sur 6/ }).getAttribute("href")).toBe("/publications/suite-C");
});

test("un nouveau chapitre reste visible dans les deux premières reprises", () => {
  bookmark("A", 500);
  bookmark("B", 400);
  bookmark("C", 300, 5);
  const next = { ...chapter("C"), publishedAt: 600, chapter: 3, publicationId: "suite-C" };
  const result = [chapter("A"), chapter("B"), { ...chapter("C"), next }];
  const ui = renderWithRouter(createElement(ContinueReading), {
    watchQuery: () => ({ localQueryResult: () => result, onUpdate: () => () => {} }),
  });
  expect(readingLinks(ui)).toEqual(["/publications/suite-C", "/publications/ch-A"]);
});

test("l’aperçu adapte la rangée de cartes à la largeur disponible sans modifier les reprises", () => {
  for (let i = 1; i <= 6; i++) bookmark(String(i), i);
  let resize;
  globalThis.ResizeObserver = class {
    constructor(update) { this.update = update; }
    observe(grid) {
      resize = count => act(() => {
        grid.style.gridTemplateColumns = Array(count).fill("180px").join(" ");
        this.update();
      });
    }
    disconnect() { resize = undefined; }
  };
  const ui = renderWithRouter(createElement(ContinueReading), guestClient());
  const first = readingLinks(ui);
  expect(first).toHaveLength(2);
  resize(5);
  expect(readingLinks(ui)).toHaveLength(5);
  resize(6);
  expect(readingLinks(ui)).toHaveLength(6);
  expect(readingLinks(ui).slice(0, 2)).toEqual(first);
  expect(ui.queryByRole("button", { name: "Voir plus" })).toBeNull();
  resize(2);
  expect(readingLinks(ui)).toEqual(first);
  fireEvent.click(ui.getByRole("button", { name: "Voir plus" }));
  expect(readingLinks(ui)).toHaveLength(6);
  ui.unmount();
  expect(resize).toBeUndefined();
});

test("une première page de chapitres retirés ne masque pas les lectures encore disponibles", () => {
  for (let i = 1; i <= 6; i++) bookmark(`privé-${i}`, i);
  bookmark("A", 0);
  const ui = renderWithRouter(createElement(ContinueReading), guestClient());
  expect(ui.getByRole("link", { name: /Reprendre Série A/ })).toBeTruthy();
  window.localStorage.clear();
  fireEvent(window, new window.StorageEvent("storage"));
  expect(ui.queryByRole("heading", { name: "Reprendre la lecture" })).toBeNull();
});

test("l’accueil connecté utilise uniquement la liste du compte, sans lire les positions locales", () => {
  bookmark("invité", 500);
  const data = {
    page: [
      { ...chapter("compte"), index: 4, pageOffset: 0 },
      { ...chapter("zoom"), index: 0, pageOffset: 0.25, chapterCount: 2, pageCount: 1 },
      { ...chapter("webtoon"), index: 1, pageOffset: 0.5, chapterCount: null, webtoon: true },
    ],
    isDone: true, continueCursor: "",
  };
  const client = {
    useAuth: () => ({ isAuthenticated: true, isLoading: false }),
    setAuth: (_, ready) => ready(true),
    clearAuth: () => {},
    watchQuery(query) {
      expect(getFunctionName(query)).toBe("comicReading:list");
      return { localQueryResult: () => data, onUpdate: () => () => {} };
    },
  };
  const ui = renderWithRouter(createElement(ContinueReading), client);
  const resume = ui.getByRole("link", { name: /Reprendre Série compte, Chapitre 2 sur 4, Page 5 sur 6/ });
  expect(resume.getAttribute("href")).toBe("/publications/ch-compte");
  expect(ui.queryByRole("progressbar")).toBeNull();
  expect(resume.contains(ui.getByRole("button", { name: /Classer « Série compte »/ }))).toBe(false);
  expect(ui.getByRole("link", { name: "Reprendre Série zoom, Chapitre 2 sur 2" })).toBeTruthy();
  expect(ui.getAllByRole("link")).toHaveLength(2);
  fireEvent.click(ui.getByRole("button", { name: "Voir plus" }));
  const webtoon = ui.getByRole("link", { name: "Reprendre Série webtoon, Chapitre 2, Webtoon" });
  expect(webtoon.textContent).not.toMatch(/Reprendre|%/);
  expect(webtoon.querySelector("img").getAttribute("src")).toBe("/webtoon.jpg");
  expect(ui.getByText("Webtoon")).toBeTruthy();
});

test("la section reste absente si le stockage est inaccessible", () => {
  Object.defineProperty(window, "localStorage", { get() { throw new Error("Stockage indisponible"); } });
  const ui = renderWithRouter(createElement(ContinueReading));
  expect(ui.container.children).toHaveLength(0);
});
