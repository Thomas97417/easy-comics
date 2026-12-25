import { expect, test } from "bun:test";
import { act, fireEvent } from "@testing-library/react/pure";
import { mount, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openBoard } from "./board-test-utils";

setupProjectTabs();

test("les deux trames s’ouvrent en pleine largeur et le panneau conserve le scénario saisi", async () => {
  const { dialog, click, tab } = await openBoard(await mount());
  for (const [view, label] of [["Chapitre", "Scénario du chapitre"], ["Série", "Résumé de l’intrigue"]]) {
    tab(view);
    const toggle = dialog.getByRole("button", { name: "Déplier · " + label, expanded: false });
    const panel = document.getElementById(toggle.getAttribute("aria-controls"));
    expect(panel.hidden).toBe(true);
    fireEvent.click(toggle);
    expect(panel.hidden).toBe(false);
    const notes = dialog.getByRole("textbox", { name: label });
    notes.focus();
    fireEvent.input(notes, { target: { value: "Un secret · " + view } });
    fireEvent.keyUp(notes, { key: "End" });
    fireEvent.blur(notes);
    click("Replier · " + label);
    expect(panel.hidden).toBe(true);
    click("Déplier · " + label);
    expect(dialog.getByRole("textbox", { name: label }).value).toBe("Un secret · " + view);
  }
});

test("replier les détails garde la carte sélectionnée, la vue d’ensemble et les outils restent accessibles", async () => {
  const studio = await mount();
  const { click, dialog } = await openBoard(studio);
  click("Utiliser cette trame");
  click("Replier · Détails de la carte");
  expect(dialog.getByRole("button", { name: "Carte · La promesse", pressed: true })).toBeTruthy();
  click("Déplier · Détails de la carte");
  expect(dialog.getByLabelText("Titre de la carte").value).toBe("La promesse");
  click("Vue d’ensemble");
  expect(dialog.getByText("À démêler")).toBeTruthy();
  click("Replier · Scénario du chapitre");
  click("Rechercher une carte");
  const input = dialog.getByRole("searchbox");
  fireEvent.input(input, { target: { value: "secret" } });
  fireEvent.keyUp(input, { key: "End" });
  click("Replier · Recherche");
  expect(dialog.queryByRole("searchbox")).toBeNull();
  click("Déplier · Recherche");
  expect(dialog.getByRole("searchbox").value).toBe("secret");
  click("Fermer la recherche");
  click("Carte · Le secret");
  expect(dialog.getByLabelText("Titre de la carte").value).toBe("Le secret");
  fireEvent.click(dialog.getByRole("group", { name: "Trame narrative" }));
  expect(dialog.getByRole("button", { name: "Déplier · Scénario du chapitre", expanded: false })).toBeTruthy();
  click("Carte · Le secret");
  click("Terminer");
  const reopened = await openBoard(studio);
  expect(reopened.dialog.getByRole("button", { name: "Déplier · Scénario du chapitre", expanded: false })).toBeTruthy();
});

test("ouvrir les détails en surimpression ne déplace pas la trame, même à faible zoom", async () => {
  const Observer = globalThis.ResizeObserver;
  let resize;
  globalThis.ResizeObserver = class extends Observer {
    constructor(update) { super(update); this.update = update; }
    observe(element) {
      if (element.getAttribute("aria-label") === "Trame narrative") resize = this.update;
    }
  };
  try {
    const { click, dialog } = await openBoard(await mount());
    const canvas = dialog.getByRole("group", { name: "Trame narrative" });
    Object.defineProperties(canvas, { clientWidth: { value: 1280 }, clientHeight: { value: 700 } });
    click("Utiliser cette trame");
    fireEvent.click(canvas);
    act(() => resize());
    for (let i = 0; i < 3; i++) click("Dézoomer");
    expect(dialog.getByText("51 %")).toBeTruthy();
    const map = canvas.querySelector("[data-beat]").parentElement;
    const initial = map.style.transform;
    click("Déplier · Scénario du chapitre");
    expect(dialog.getByRole("complementary", { name: "Écriture du scénario" }).classList.contains("absolute")).toBe(true);
    expect(map.style.transform).toBe(initial);
    click("Carte · Le secret");
    expect(dialog.getByLabelText("Titre de la carte").value).toBe("Le secret");
    expect(map.style.transform).toBe(initial);
    click("Replier · Détails de la carte");
    click("Déplier · Détails de la carte");
    expect(map.style.transform).toBe(initial);
    click("Rechercher une carte");
    fireEvent.keyDown(dialog.getByRole("searchbox"), { key: "Enter" });
    expect(map.style.transform).not.toBe(initial);
    click("Dézoomer");
    const before = map.style.transform;
    click("Replier · Détails de la carte");
    click("Déplier · Détails de la carte");
    expect(map.style.transform).toBe(before);
    click("Cadrer toute la trame");
    expect(dialog.getByText("100 %")).toBeTruthy();
  } finally {
    globalThis.ResizeObserver = Observer;
  }
});
