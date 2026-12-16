import { expect, test } from "bun:test";
import { fireEvent } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { createElement, Fragment } from "react";
import { PublicationComments } from "../publication-comments";
import { renderReader, setupReaderTests } from "./reader-test-utils";

setupReaderTests();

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

test("le raccourci des commentaires préserve le marque-page et retourne au même endroit", () => {
  const reader = scrollingReader();
  const { view } = reader;
  fireEvent.scroll(view, { target: { scrollTop: 1240 } });
  fireEvent.click(reader.getByRole("link", { name: "Commentaires (0)" }));
  fireEvent.scroll(view, { target: { scrollTop: 3600 } });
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
