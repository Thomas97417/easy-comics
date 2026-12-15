import { expect, test } from "bun:test";
import { act } from "@testing-library/react/pure";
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

test("la bulle permet de revenir à la planche et suit la remontée manuelle malgré l’ancre", () => {
  const comments = document.createElement("section");
  comments.id = "commentaires";
  document.body.append(comments);
  const targets = new Map();
  window.IntersectionObserver = class {
    constructor(notify) { this.notify = notify; }
    observe(target) { targets.set(target, this.notify); }
    disconnect() { targets.clear(); }
  };
  const visible = (target, isIntersecting) => act(() => targets.get(target)([{ target, isIntersecting }]));

  const reader = renderReader(["1", "2", "3"]);
  reader.key("ArrowRight");
  reader.click("Zoom avant");
  const section = reader.getByRole("region", { name: "Lecteur de bande dessinée" });
  const link = reader.getByRole("link", { name: "Commentaires (0)" });
  expect(link.hash).toBe("#commentaires");

  window.history.replaceState(null, "", "#commentaires");
  visible(comments, true);
  expect(reader.getByRole("link", { name: "Retour à la lecture" })).toBe(link);
  expect(link.hash).toBe("#haut-de-page");
  visible(section, false);
  expect(link.classList.contains("fixed")).toBe(true);

  visible(section, true);
  visible(comments, false);
  expect(link.classList.contains("fixed")).toBe(false);
  expect(link.hash).toBe("#commentaires");
  expect(reader.images()).toEqual(["2"]);
  expect(reader.getByRole("button", { name: "Réinitialiser le zoom" }).textContent).toBe("125 %");
  reader.unmount();
  expect(targets.size).toBe(0);
});
