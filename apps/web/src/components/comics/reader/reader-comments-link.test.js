import { expect, test } from "bun:test";
import { act, fireEvent } from "@testing-library/react/pure";
import { createElement } from "react";
import { ReaderCommentsLink } from "./reader-comments-link";
import { renderReader, renderWithRouter, setupReaderTests } from "./reader-test-utils";

setupReaderTests();

test("le raccourci des commentaires garde le nombre exact dans son nom et son infobulle", () => {
  const reader = renderWithRouter(createElement(ReaderCommentsLink, { count: 15_329 }));
  const link = reader.getByRole("link", { name: /Commentaires \(15\s329\)/ });
  expect(link.title).toBe("Commentaires (15\u202f329)");
  expect(link.textContent.trim()).toBe("15,3\u00a0k");
});

function trackVisibility() {
  const targets = new Map();
  window.IntersectionObserver = class {
    constructor(notify) { this.notify = notify; }
    observe(target) { targets.set(target, this.notify); }
    disconnect() { targets.clear(); }
  };
  const visible = (target, isIntersecting) => act(() => targets.get(target)([{ target, isIntersecting }]));
  return { targets, visible };
}

test("un lien direct vers les commentaires du webtoon permet de revenir à la fin du chapitre", () => {
  const { visible } = trackVisibility();
  window.history.replaceState(null, "", "#commentaires");
  let destination;
  window.HTMLElement.prototype.scrollIntoView = function () { destination = this; };
  const reader = renderReader(["début", "fin"], "serie", "ep1", undefined, {
    webtoon: true, children: createElement("section", { id: "commentaires" }),
  });
  const comments = reader.view.querySelector("#commentaires");
  expect(destination).toBe(comments);
  visible(comments, true);
  expect(reader.getByRole("link", { name: "Commentaires (0)" }).hash).toBe("#commentaires");
  expect(reader.getByRole("link", { name: "Retour à la lecture" }).hash).toBe("#fin-du-chapitre");
  visible(comments, false);
  expect(reader.queryByRole("link", { name: "Retour à la lecture" })).toBeNull();
  expect(reader.getByRole("link", { name: "Commentaires (0)" }).hash).toBe("#commentaires");
});

test("la bulle permet de revenir à la planche et suit la remontée manuelle malgré l’ancre", () => {
  const comments = document.createElement("section");
  comments.id = "commentaires";
  document.body.append(comments);
  const footerReturn = document.createElement("a");
  footerReturn.href = "#haut-de-page";
  document.querySelector("footer").append(footerReturn);
  const { targets, visible } = trackVisibility();

  const reader = renderReader(["1", "2", "3"]);
  reader.key("ArrowRight");
  reader.click("Zoom arrière");
  const section = reader.getByRole("region", { name: "Lecteur de bande dessinée" });
  const link = reader.getByRole("link", { name: "Commentaires (0)" });
  expect(link.hash).toBe("#commentaires");

  window.history.replaceState(null, "", "#commentaires");
  visible(comments, true);
  expect(reader.getByRole("link", { name: "Retour à la lecture" })).toBe(link);
  expect(link.hash).toBe("#haut-de-page");
  visible(section, false);
  expect(link.classList.contains("fixed")).toBe(true);
  expect(link.textContent).toBe("Retour à la lecture");
  visible(footerReturn, true);
  expect(link.classList.contains("fixed")).toBe(false);
  visible(footerReturn, false);
  expect(link.classList.contains("fixed")).toBe(true);

  visible(section, true);
  visible(comments, false);
  expect(link.classList.contains("fixed")).toBe(false);
  expect(link.hash).toBe("#commentaires");
  expect(reader.images()).toEqual(["2"]);
  expect(reader.getByRole("button", { name: "Réinitialiser le zoom" }).textContent).toBe("75 %");
  reader.unmount();
  expect(targets.size).toBe(0);
});

for (const [mode, pages] of [["Page entière", ["2"]], ["Double page", ["3", "4"]]]) {
  test(`${mode} agrandie défile avec les commentaires sans tourner la page`, () => {
    const { visible } = trackVisibility();
    const children = createElement("section", { id: "commentaires" }, "Discussion");
    const reader = renderReader(["1", "2", "3", "4", "5"], "album", "bd", undefined, { children });
    reader.click(mode);
    reader.key("ArrowRight");
    const { view } = reader;
    Object.defineProperties(view, {
      clientHeight: { value: 500 }, scrollHeight: { value: 1900 },
      clientWidth: { value: 800 }, scrollWidth: { value: 1000 },
    });
    reader.click("Zoom avant");
    const comments = reader.getByText("Discussion");
    expect(view.contains(comments)).toBe(true);
    Object.defineProperty(view.querySelector(".reader-details"), "offsetTop", { value: 625 });

    fireEvent.scroll(view, { target: { scrollTop: 80, scrollLeft: 130 } });
    fireEvent.click(reader.getByRole("link", { name: "Commentaires (0)" }));
    fireEvent.scroll(view, { target: { scrollTop: 750, scrollLeft: 0 } });
    visible(comments, true);
    const back = reader.getByRole("link", { name: "Retour à la lecture" });
    expect(back.classList.contains("fixed")).toBe(false);
    fireEvent.click(back);
    expect(view.scrollTop).toBe(80);
    expect(view.scrollLeft).toBe(130);
    fireEvent.scroll(view);
    visible(comments, false);

    fireEvent.scroll(view, { target: { scrollTop: 750 } });
    fireEvent.scroll(view, { target: { scrollTop: 25 } });
    expect(reader.images()).toEqual(pages);
    expect(reader.getByRole("button", { name: "Réinitialiser le zoom" }).textContent).toBe("125 %");
    reader.key("0");
    expect(view.contains(reader.getByText("Discussion"))).toBe(false);
    expect(reader.images()).toEqual(pages);
  });
}
