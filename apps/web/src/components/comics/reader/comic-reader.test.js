import { expect, test } from "bun:test";
import { fireEvent } from "@testing-library/react/pure";
import { createElement } from "react";
import { renderReader, renderWithRouter, setupReaderTests } from "./reader-test-utils";
import { SeriesReadLink } from "./series-read-link";

setupReaderTests();

test("en page entière, chaque moitié de la planche tourne la page dans le bon sens", () => {
  const { view, images, key } = renderReader(["1", "2", "3"]);
  function clickPage(clientX) {
    const sheet = view.querySelector(".reader-sheet");
    sheet.getBoundingClientRect = () => ({ left: 300, width: 400 });
    fireEvent.click(sheet.querySelector("img"), { clientX });
  }

  clickPage(450);
  expect(images()).toEqual(["1"]);
  clickPage(550);
  expect(images()).toEqual(["2"]);
  key("f");
  clickPage(550);
  expect(images()).toEqual(["3"]);
  clickPage(550);
  expect(images()).toEqual(["3"]);
  clickPage(450);
  expect(images()).toEqual(["2"]);
});

test("le clic sur la planche ne tourne pas la page en zoom avant ou en double page", () => {
  const { click, view, images } = renderReader(["1", "2", "3"]);
  click("Zoom avant");
  fireEvent.click(view.querySelector("img"), { clientX: 600 });
  expect(images()).toEqual(["1"]);
  click("Double page");
  fireEvent.click(view.querySelector("img"), { clientX: 600 });
  expect(images()).toEqual(["1", "2"]);
});

test("les flèches respectent les limites et la double page impaire, même en changeant de mode", () => {
  const { click, images, key } = renderReader(["1", "2", "3", "4", "5"]);
  key("ArrowLeft");
  expect(images()).toEqual(["1"]);
  key("ArrowRight");
  expect(images()).toEqual(["2"]);
  click("Double page");
  expect(images()).toEqual(["1", "2"]);
  key("ArrowRight");
  expect(images()).toEqual(["3", "4"]);
  key("ArrowRight");
  key("ArrowRight");
  expect(images()).toEqual(["5"]);
  key("ArrowLeft");
  click("Défilement");
  expect(images()).toEqual(["1", "2", "3", "4", "5"]);
  key("ArrowRight");
  click("Page entière");
  expect(images()).toEqual(["4"]);
  key("Home");
  expect(images()).toEqual(["1"]);
  key("End");
  expect(images()).toEqual(["5"]);
});

test("les champs, les raccourcis du navigateur et les gestes de zoom ne tournent pas les pages", () => {
  const { images, view, key } = renderReader(["1", "2", "3"]);
  fireEvent.keyDown(document.querySelector("textarea"), { key: "ArrowRight" });
  key("ArrowRight", { altKey: true });
  key("ArrowRight", { metaKey: true });
  const swipe = () => {
    fireEvent.touchStart(view, { touches: [{ clientX: 240, clientY: 10 }] });
    fireEvent.touchEnd(view, { touches: [], changedTouches: [{ clientX: 40, clientY: 15 }] });
  };
  key("+", { shiftKey: true });
  swipe();
  expect(images()).toEqual(["1"]);
  key("0");
  swipe();
  expect(images()).toEqual(["2"]);
});

test("le défilement libre met à jour la position et conserve la bonne planche en quittant ce mode", () => {
  const { click, view, images, key } = renderReader(["1", "2", "3", "4"]);
  click("Défilement");
  Object.defineProperties(view, { clientHeight: { value: 500 }, scrollHeight: { value: 3200 } });
  view.querySelectorAll("[data-page]").forEach((page, index) => {
    Object.defineProperties(page, { offsetTop: { value: 800 * index }, offsetHeight: { value: 800 } });
  });
  fireEvent.scroll(view, { target: { scrollTop: 1700 } });
  key("ArrowLeft");
  expect(view.scrollTop).toBe(800);
  click("Page entière");
  expect(images()).toEqual(["2"]);
});

test("une planche unique propose la pleine largeur et conserve la transcription en cas d’erreur", () => {
  const alt = "Le train traverse la forêt.";
  const { click, queryByRole, getByRole, getByText } = renderReader([{ src: "/page.webp", width: 900, height: 600, alt }]);
  expect(queryByRole("button", { name: "Double page" })).toBeNull();
  click("Pleine largeur");
  fireEvent.error(getByRole("img", { name: alt }));
  expect(getByText(alt)).toBeTruthy();
  expect(getByText("Page 1 indisponible.")).toBeTruthy();
});

test("le plein écran de secours conserve la page et libère la navigation à la sortie", () => {
  const { key, getByRole, images } = renderReader([null, "suite"]);
  const footer = document.querySelector("footer");
  key("f");
  expect(getByRole("button", { name: "Quitter le plein écran" })).toBeTruthy();
  expect(footer.inert).toBe(true);
  key("ArrowRight");
  key("Escape");
  expect(getByRole("button", { name: "Plein écran" })).toBeTruthy();
  expect(footer.inert).toBe(false);
  expect(images()).toEqual(["suite"]);
});

test("chaque série reprend au bon chapitre et conserve sa page même après une autre lecture", () => {
  const pages = ["1", "2", "3", "4"];
  const first = renderReader(pages, "album", "chapitre2");
  first.click("Double page");
  first.key("ArrowRight");
  first.unmount();

  const single = renderReader(["unique"], "autre");
  expect(single.images()).toEqual(["unique"]);
  single.unmount();

  const series = { _id: "album", chapterCount: 2 };
  const chapters = [1, 2].map((chapter) => ({ _id: `chapitre${chapter}`, series: { ...series, chapter }, pageCount: 4 }));
  const detail = renderWithRouter(createElement(SeriesReadLink, { series, chapters, hasMore: false }));
  const resume = detail.getByRole("link", { name: /Reprendre la lecture Chapitre 2 · Page 3 sur 4/ });
  expect(resume.getAttribute("href")).toBe("/publications/chapitre2");
  detail.unmount();

  const back = renderReader(pages, "album", "chapitre2");
  expect(back.images()).toEqual(["3", "4"]);
  back.unmount();

  const other = renderReader(pages, "album", "chapitre1");
  expect(other.images()).toEqual(["1", "2"]);
});

test("une fermeture immédiate conserve le zoom et la position précise dans la planche", () => {
  let height = 1000;
  Object.defineProperties(window.HTMLElement.prototype, {
    clientWidth: { get: () => 600 }, scrollWidth: { get: () => 900 },
    clientHeight: { get: () => 500 }, scrollHeight: { get: () => 3 * height },
    offsetHeight: { get: () => height }, offsetTop: { get() { return Number(this.dataset.page ?? 0) * height; } },
  });
  const pages = ["1", "2", "3"];
  const first = renderReader(pages);
  first.click("Défilement");
  first.click("Zoom avant");
  fireEvent.scroll(first.view, { target: { scrollTop: 1200, scrollLeft: 130 } });
  fireEvent.scroll(first.view, { target: { scrollTop: 1456, scrollLeft: 185 } });
  first.unmount();

  const back = renderReader(pages);
  expect(back.getByRole("button", { name: "Défilement" }).getAttribute("aria-pressed")).toBe("true");
  expect(back.getByRole("button", { name: "Réinitialiser le zoom" }).textContent).toBe("125 %");
  expect(back.view.scrollTop).toBe(1456);
  expect(back.view.scrollLeft).toBe(185);
  back.key("f");
  expect(back.view.scrollTop).toBe(1456);
  back.key("Escape");
  expect(back.view.scrollLeft).toBe(185);
  // Le navigateur recadre d'abord la planche quand la fenêtre rétrécit.
  height = 500;
  fireEvent.scroll(back.view, { target: { scrollTop: 1000 } });
  expect(back.view.scrollTop).toBe(728);
  back.click("Page entière");
  expect(back.images()).toEqual(["2"]);
});

test("une position périmée ou corrompue ne bloque pas la lecture", () => {
  const first = renderReader(["1", "2", "3"]);
  first.key("End");
  first.unmount();
  const shorter = renderReader(["1", "2"]);
  expect(shorter.images()).toEqual(["2"]);
  shorter.unmount();

  window.localStorage.setItem("trame:reading:series:album", "{");
  window.localStorage.setItem("trame:reading-mode", "inconnu");
  const fallback = renderReader(["1", "2"]);
  expect(fallback.images()).toEqual(["1"]);
  fallback.unmount();

  Object.defineProperty(window, "localStorage", { get() { throw new Error("Stockage indisponible"); } });
  const blocked = renderReader(["1", "2"]);
  blocked.click("Double page");
  expect(blocked.images()).toEqual(["1", "2"]);
});

test("le webtoon impose le défilement sans écraser la préférence des planches", () => {
  window.localStorage.setItem("trame:reading-mode", "spread");
  const reader = renderReader(["debut", "fin"], "histoire", "ep1", undefined,
    { webtoon: true, nextChapter: { _id: "ep2", title: "La suite" } });
  expect(reader.images()).toEqual(["debut", "fin"]);
  expect(reader.view.querySelector("[data-mode=scroll]")).toBeTruthy();
  expect(reader.queryByRole("button", { name: "Double page" })).toBeNull();
  expect(reader.queryByRole("button", { name: "Page suivante" })).toBeNull();
  expect(reader.getByRole("link", { name: "Vince" }).getAttribute("href")).toBe("/createurs/auteur");
  expect(reader.getByRole("link", { name: "Voir la série" }).getAttribute("href")).toBe("/series/histoire");
  expect(reader.getByRole("button", { name: "Lire le chapitre suivant" })).toBeTruthy();
  expect(reader.getByRole("progressbar", { name: "Progression dans le chapitre" })).toBeTruthy();
  expect(JSON.parse(window.localStorage.getItem("trame:reading:series:histoire")).mode).toBe("scroll");
  reader.unmount();
  const classic = renderReader(["1", "2"]);
  expect(classic.images()).toEqual(["1", "2"]);
  expect(classic.getByRole("button", { name: "Double page" }).getAttribute("aria-pressed")).toBe("true");
});

test("le webtoon, les commentaires et le pied de page défilent ensemble sans rallonger la lecture", () => {
  const children = createElement("div", { id: "publication" },
    createElement("section", { id: "commentaires" }, "Discussion"), createElement("footer", null, "Pied de page"));
  const reader = renderReader(["première", "dernière"], "serie", "ep1", undefined, { webtoon: true, children });
  const { view } = reader;
  expect(view.contains(reader.getByText("Discussion"))).toBe(true);
  expect(view.contains(reader.getByText("Pied de page"))).toBe(true);
  expect(view.contains(document.getElementById("haut-de-page"))).toBe(true);
  Object.defineProperties(view, { clientHeight: { value: 500 }, scrollHeight: { value: 5600 } });
  Object.defineProperty(view.querySelector(".reader-details"), "offsetTop", { value: 3200 });
  Object.defineProperty(view.querySelector(".reader-sheets"), "clientHeight", { value: 3000 });
  view.querySelectorAll("[data-page]").forEach((page, index) => {
    Object.defineProperties(page, { offsetTop: { value: 1500 * index }, offsetHeight: { value: 1500 } });
  });

  reader.key("End");
  expect(view.scrollTop).toBe(2700);
  fireEvent.scroll(view);
  const saved = () => JSON.parse(window.localStorage.getItem("trame:reading:series:serie"));
  expect(saved()).toMatchObject({ index: 1, y: 0.8 });
  fireEvent.scroll(view, { target: { scrollTop: 5100 } });
  fireEvent(window, new window.Event("pagehide"));
  expect(saved()).toMatchObject({ index: 1, y: 0.8 });
  const progress = reader.getByRole("progressbar");
  expect(progress.value).toBe(1);
  fireEvent.scroll(view, { target: { scrollTop: 1250 } });
  expect(progress.value).toBe(0.5);

  reader.key("f");
  expect(view.querySelector(".reader-details").hidden).toBe(true);
  reader.key("Escape");
  expect(view.querySelector(".reader-details").hidden).toBe(false);
  reader.click("Relire le chapitre");
  expect(view.scrollTop).toBe(0);
  expect(document.activeElement).toBe(view);
});

test("le lecteur public ouvre le manga sur la couverture puis affiche la double page de droite à gauche", () => {
  const { images, click, key } = renderReader(["1", "2", "3", "4", "5"], "manga", "chapitre", undefined, {
    readingDirection: "rtl", firstPageAlone: true,
  });
  click("Double page");
  expect(images()).toEqual(["1"]);
  key("ArrowLeft");
  expect(images()).toEqual(["3", "2"]);
  key("ArrowLeft");
  expect(images()).toEqual(["5", "4"]);
  key("ArrowRight");
  expect(images()).toEqual(["3", "2"]);
});
