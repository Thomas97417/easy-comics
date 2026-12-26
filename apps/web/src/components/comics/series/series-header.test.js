import { expect, test } from "bun:test";
import { fireEvent } from "@testing-library/react/pure";
import { createElement } from "react";
import { saveProgress, seriesProgressKey } from "@/lib/comic/reading-progress";
import { renderWithRouter, setupReaderTests } from "../reader/reader-test-utils";
import { SeriesHeader } from "./series-header";

setupReaderTests();

function renderHeader(cover, images, overrides) {
  const series = {
    _id: "mars", title: "Mars", genre: "Science-fiction", cover, creator: { _id: "alice", name: "Alice" },
    chapterCount: images.length, latestChapter: images.length, likeCount: 2, viewCount: 19, viewer: null,
    lastPublishedAt: Date.UTC(2026, 1, 3), description: "Mission sur Mars", ...overrides,
  };
  const chapters = images.map((image, index) => ({
    _id: `ch${index + 1}`, cover: image, title: `Mission ${index + 1}`, pageCount: 4, series: { ...series, chapter: index + 1 },
  }));
  return renderWithRouter(createElement(SeriesHeader, { series, chapters, hasMore: false }));
}

test("l’en-tête sans couverture conserve les informations et les actions de la série", () => {
  const ui = renderHeader(null, [null]);
  expect(ui.queryByRole("img")).toBeNull();
  expect(ui.queryByText(/^série$/i)).toBeNull();
  expect(ui.getByRole("heading", { name: "Mars", level: 1 })).toBeTruthy();
  expect(ui.getByText("19 vues")).toBeTruthy();
  expect(ui.getByText("1 chapitre")).toBeTruthy();
  expect(ui.getByText("Mission sur Mars")).toBeTruthy();
  expect(ui.getByRole("time").dateTime).toBe("2026-02-03T00:00:00.000Z");
  expect(ui.getByRole("link", { name: "Alice" }).getAttribute("href")).toBe("/createurs/alice");
  expect(ui.getByRole("link", { name: "Lire le chapitre" }).getAttribute("href")).toBe("/publications/ch1");
  expect(ui.getByRole("link", { name: "Suivre" })).toBeTruthy();
  expect(ui.getByRole("link", { name: /ma bibliothèque/ }).getAttribute("href")).toContain("/sign-in");
  expect(ui.getByRole("link", { name: "S’abonner" })).toBeTruthy();
});

test("les actions de reprise et de suivi conservent le repère de lecture et le compteur", () => {
  saveProgress(seriesProgressKey("mars"), {
    publicationId: "ch2", index: 2, mode: "page", x: 0.5, y: 0, zoom: 100,
  }, 2);
  const ui = renderHeader(null, [null, null]);
  const resume = ui.getByRole("link", { name: "Reprendre la lecture Chapitre 2 · Page 3 sur 4" });
  expect(resume.getAttribute("href")).toBe("/publications/ch2");
  expect(resume.textContent).toContain("Ch. 2 · p. 3/4");
  expect(ui.getByRole("link", { name: /J’aime 2/ }).getAttribute("href")).toContain("/sign-in");
});

test("les tags visibles et dépliés de la série ouvrent leur collection", () => {
  const collections = {
    "Science-fiction": "science-fiction", Enquête: "enquete", "Tranche de vie": "tranche-de-vie",
    Réincarnation: "reincarnation", "LGBTQ+": "lgbtq-plus", Shōnen: "shonen", Yōkai: "yokai",
  };
  const ui = renderHeader(null, [null], { tags: Object.keys(collections) });
  expect(ui.getByRole("link", { name: "Enquête" }).getAttribute("href")).toBe("/tags/enquete");
  expect(ui.queryByRole("link", { name: "Shōnen" })).toBeNull();
  fireEvent.click(ui.getByRole("button", { name: "+ 2 tags" }));
  for (const [tag, slug] of Object.entries(collections)) {
    expect(ui.getByRole("link", { name: tag }).getAttribute("href")).toBe(`/tags/${slug}`);
  }
  fireEvent.click(ui.getByRole("button", { name: "Réduire" }));
  expect(ui.queryByRole("link", { name: "Yōkai" })).toBeNull();
});

test("un webtoon ouvre la même collection sans filtre de format", () => {
  const ui = renderHeader(null, [null], { webtoon: true, tags: ["Action"] });
  expect(ui.getByRole("link", { name: "Action" }).getAttribute("href")).toBe("/tags/action");
});

test("les compteurs de la série sont abrégés et conservent leur valeur exacte accessible", () => {
  const ui = renderHeader(null, [null], { likeCount: 950_000, viewCount: 1_234_567 });
  expect(ui.getByRole("link", { name: /J’aime 950\s000/ })).toBeTruthy();
  expect(ui.getByText("950 k").closest("[title]").title).toBe("950\u202f000 mentions J’aime");
  expect(ui.getByText("1,2 M vues").getAttribute("aria-hidden")).toBe("true");
  expect(ui.getByText("1 234 567 vues").classList.contains("sr-only")).toBe(true);
});

test("une illustration unique sert de couverture et reste entière en portrait", () => {
  const ui = renderHeader(null, ["couverture.webp", "couverture.webp"]);
  const image = ui.getByRole("img", { name: "Couverture de la série « Mars »" });
  expect(ui.container.querySelectorAll("img")).toHaveLength(1);
  expect(image.getAttribute("src")).toBe("couverture.webp");
  expect(image.style.clipPath).toContain("url(");
  Object.defineProperties(image, { naturalWidth: { value: 600 }, naturalHeight: { value: 800 } });
  fireEvent.load(image);
  expect(image.style.clipPath).toBe("");
});

test("les deux aperçus distincts ouvrent leurs chapitres même si des couvertures sont réutilisées", () => {
  const ui = renderHeader("a.webp", ["a.webp", null, "b.webp", "b.webp", "c.webp", "d.webp"]);
  expect([...ui.container.querySelectorAll("img")].map((image) => image.getAttribute("src")))
    .toEqual(["a.webp", "b.webp", "c.webp"]);
  expect(ui.getByRole("link", { name: "Lire le premier chapitre" }).getAttribute("href")).toBe("/publications/ch1");
  for (const number of [3, 5]) {
    const link = ui.getByRole("link", { name: `Lire le chapitre ${number} · Mission ${number}` });
    expect(link.getAttribute("href")).toBe(`/publications/ch${number}`);
  }
});
