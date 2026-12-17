import { expect, test } from "bun:test";
import { fireEvent } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { createElement, Fragment } from "react";
import { PublicationComments } from "../publication-comments";
import { renderReader, setupReaderTests } from "./reader-test-utils";

setupReaderTests();

test("l’en-tête du webtoon se masque à la descente et revient en remontant ou en touchant une case", () => {
  const reader = renderReader(["1", "2"], "serie", "ep1", undefined, { webtoon: true });
  const { view } = reader;
  const section = reader.getByRole("region", { name: "Lecteur de bande dessinée" });
  Object.defineProperties(view, { clientHeight: { value: 500 }, scrollHeight: { value: 3000 } });
  Object.defineProperty(view.querySelector(".reader-details"), "offsetTop", { value: 2000 });
  const scroll = (scrollTop) => fireEvent.scroll(view, { target: { scrollTop } });
  const hidden = () => section.hasAttribute("data-header-hidden");

  scroll(40);
  expect(hidden()).toBe(false);
  scroll(300);
  expect(hidden()).toBe(true);
  scroll(298);
  expect(hidden()).toBe(true);
  scroll(250);
  expect(hidden()).toBe(false);
  scroll(450);
  expect(hidden()).toBe(true);
  fireEvent.click(view.querySelector("img"));
  expect(hidden()).toBe(false);

  scroll(2540);
  scroll(2500);
  expect(hidden()).toBe(true);
  scroll(1600);
  expect(hidden()).toBe(true);
  scroll(1400);
  expect(hidden()).toBe(false);
  scroll(0);
  expect(hidden()).toBe(false);
});

function scrollingReader() {
  const children = createElement(Fragment, null,
    createElement("div", { id: "publication" }, createElement("section", { id: "commentaires" }, "Discussion")),
    createElement("footer", null, "Pied de page"));
  const reader = renderReader(["1", "2", "3"], "album", "bd", undefined, { children });
  const { view } = reader;
  expect(view.contains(reader.getByText("Discussion"))).toBe(false);
  reader.click("Défilement");
  Object.defineProperties(view, { clientHeight: { value: 500 }, scrollHeight: { value: 4600 } });
  Object.defineProperty(view.querySelector(".reader-details"), "offsetTop", { value: 3000 });
  view.querySelectorAll("[data-page]").forEach((page, index) => {
    Object.defineProperties(page, { offsetTop: { value: 1000 * index }, offsetHeight: { value: 1000 } });
  });
  return reader;
}

test("en défilement, les planches, les commentaires et le pied de page partagent la même zone", () => {
  const reader = scrollingReader();
  const { view } = reader;
  expect(view.contains(reader.getByText("Discussion"))).toBe(true);
  expect(view.contains(reader.getByText("Pied de page"))).toBe(true);
  expect(view.contains(document.getElementById("haut-de-page"))).toBe(true);
  fireEvent.scroll(view, { target: { scrollTop: 3150 } });
  expect(reader.getByRole("status").textContent).toContain("3 / 3");
  fireEvent.scroll(view, { target: { scrollTop: 1200 } });
  expect(reader.getByRole("status").textContent).toContain("2 / 3");
  reader.click("Page entière");
  expect(reader.images()).toEqual(["2"]);
  expect(view.contains(reader.getByText("Discussion"))).toBe(false);
  reader.click("Double page");
  expect(view.contains(reader.getByText("Pied de page"))).toBe(false);
});

test("en défilement, les barres de la BD s’effacent ensemble et reviennent en remontant ou au toucher", () => {
  const reader = scrollingReader();
  const { view } = reader;
  const section = reader.getByRole("region", { name: "Lecteur de bande dessinée" });
  const controls = section.querySelector(".reader-controls");
  expect(section.dataset.readerScroll).toBe("scroll");
  expect(controls.contains(reader.getByRole("group", { name: "Zoom" }))).toBe(true);
  const end = view.querySelector("#fin-du-chapitre");
  expect(end.compareDocumentPosition(reader.getByText("Discussion")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.scroll(view, { target: { scrollTop: 1400 } });
  expect(section.hasAttribute("data-header-hidden")).toBe(true);
  fireEvent.click(view.querySelector("img"));
  expect(section.hasAttribute("data-header-hidden")).toBe(false);
  fireEvent.scroll(view, { target: { scrollTop: 1800 } });
  expect(section.hasAttribute("data-header-hidden")).toBe(true);
  fireEvent.scroll(view, { target: { scrollTop: 1200 } });
  expect(section.hasAttribute("data-header-hidden")).toBe(false);
  fireEvent.scroll(view, { target: { scrollTop: 2800 } });
  expect(controls.hasAttribute("data-return")).toBe(false);
  fireEvent.scroll(view, { target: { scrollTop: 2700 } });
  expect(section.hasAttribute("data-header-hidden")).toBe(false);
  reader.click("Relire le chapitre");
  expect(view.scrollTop).toBe(0);
  expect(reader.getByRole("status").textContent).toContain("1 / 3");
});

test("le raccourci des commentaires préserve le marque-page et retourne au même endroit", () => {
  const reader = scrollingReader();
  const { view } = reader;
  fireEvent.scroll(view, { target: { scrollTop: 1240 } });
  fireEvent.click(reader.getByRole("link", { name: "Commentaires (0)" }));
  fireEvent.scroll(view, { target: { scrollTop: 3600 } });
  expect(reader.container.querySelector(".reader-controls").hasAttribute("data-return")).toBe(true);
  fireEvent(window, new window.Event("pagehide"));
  expect(JSON.parse(window.localStorage.getItem("trame:reading:series:album")))
    .toMatchObject({ index: 1, y: 0.24, completedThrough: null });
  fireEvent.click(reader.getByRole("link", { name: "Retour aux planches" }));
  expect(view.scrollTop).toBe(1240);
  expect(document.activeElement).toBe(view);
});

test("un commentaire en cours de rédaction reste disponible en changeant de mode", () => {
  const account = { userId: "alice", mode: "scroll", progress: null };
  const comments = { page: [], isDone: true, continueCursor: "" };
  const client = {
    useAuth: () => ({ isAuthenticated: true, isLoading: false }),
    setAuth: (_, ready) => ready(true),
    clearAuth: () => {},
    watchQuery: (query) => ({
      localQueryResult: () => getFunctionName(query) === "comicReading:get" ? account : comments,
      onUpdate: () => () => {},
    }),
    async mutation() {},
  };
  const children = createElement(PublicationComments, { publicationId: "bd", count: 0 });
  const reader = renderReader(["1", "2"], "album", "bd", client, { children });
  const field = () => reader.getByRole("textbox", { name: "Votre commentaire" });
  window.HTMLElement.prototype.attachEvent = () => {};
  window.HTMLElement.prototype.detachEvent = () => {};
  fireEvent.focusIn(field());
  fireEvent.change(field(), { target: { value: "La dernière case…" } });
  fireEvent.keyUp(field(), { key: "End" });
  reader.click("Page entière");
  expect(field().value).toBe("La dernière case…");
  reader.click("Défilement");
  expect(field().value).toBe("La dernière case…");
});
