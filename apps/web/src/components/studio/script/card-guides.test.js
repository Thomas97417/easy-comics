import { expect, test } from "bun:test";
import { fireEvent, within } from "@testing-library/react/pure";
import { mount, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openBoard } from "./board-test-utils";

setupProjectTabs();

async function setup() {
  window.PointerEvent ??= window.MouseEvent;
  const { dialog, click, tab } = await openBoard(await mount());
  click("Utiliser cette trame");
  click("Cadrer toute la trame");
  const canvas = dialog.getByRole("group", { name: "Trame narrative" });
  const card = dialog.getByRole("button", { name: "Carte · La promesse" });
  return { dialog, click, tab, canvas, card, box: card.closest("[data-beat]") };
}

const start = { button: 0, clientX: 100, clientY: 100 };

test("sous zoom, la position aimantée correspond à l’aperçu et le déplacement s’annule en une fois", async () => {
  const { canvas, card, box, click } = await setup();
  click("Zoomer");
  const end = { clientX: 130, clientY: 105 };
  fireEvent.pointerDown(card, start);
  fireEvent.pointerMove(card, end);
  expect(box.style.top).toBe("0px");
  expect(box.style.left).toBe("24px");
  const line = () => canvas.querySelector('[data-alignment="y"]');
  expect(line().style.width).toBe("630px");
  fireEvent.pointerMove(card, { ...end, altKey: true });
  expect(box.style.top).toBe("4px");
  expect(line()).toBeNull();
  fireEvent.pointerMove(card, end);
  fireEvent.pointerUp(card, end);
  expect(line()).toBeNull();
  expect(box.style.top).toBe("0px");
  expect(box.style.left).toBe("24px");
  click("Annuler");
  expect(box.style.left).toBe("0px");
});

test("les mesures remplacent temporairement les intitulés des liens qu’elles recouvrent", async () => {
  const { canvas, card, click, dialog } = await setup();
  const map = within(canvas);
  const end = { clientX: 104, clientY: 103 };
  expect(map.getByText("Provoque")).toBeTruthy();
  fireEvent.pointerDown(card, start);
  fireEvent.pointerMove(card, end);
  expect(map.getAllByText("104")).toHaveLength(2);
  expect(map.queryByText("Provoque")).toBeNull();
  fireEvent.pointerUp(card, end);
  expect(map.getByText("Provoque")).toBeTruthy();
  expect(map.queryByText("104")).toBeNull();
  // La carte a retrouvé sa position initiale. Il n’y a que le modèle à annuler.
  click("Annuler");
  expect(dialog.getByRole("button", { name: "Utiliser cette trame" })).toBeTruthy();
});

test("l’aimant contrôle aussi les repères de taille et son réglage est commun aux deux trames", async () => {
  const { canvas, dialog, click, tab, box } = await setup();
  const corner = dialog.getByTitle("Redimensionner la carte · Coin inférieur droit");
  const end = { clientX: 140, clientY: 105 };
  fireEvent.pointerDown(corner, start);
  fireEvent.pointerMove(corner, end);
  expect(box.style.height).toBe("134px");
  expect(within(canvas).getAllByText("134")).toHaveLength(2);
  fireEvent.pointerCancel(corner);
  expect(within(canvas).queryByText("134")).toBeNull();
  expect(box.style.width).toBe("212px");
  click("Repères intelligents");
  fireEvent.pointerDown(corner, start);
  fireEvent.pointerMove(corner, end);
  expect(box.style.height).toBe("139px");
  expect(within(canvas).queryByText("134")).toBeNull();
  fireEvent.pointerUp(corner, end);
  expect(dialog.getByLabelText("Hauteur de la carte").value).toBe("139");
  tab("Série");
  click("Utiliser cette trame");
  expect(dialog.getByRole("button", { name: "Repères intelligents" }).getAttribute("aria-pressed")).toBe("false");
});
