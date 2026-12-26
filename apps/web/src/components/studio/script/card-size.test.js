import { expect, test } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react/pure";
import { currentDraftKey, readDraft } from "@/lib/comic/storage";
import { mount, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openBoard } from "./board-test-utils";

setupProjectTabs();

test("redimensionner sous zoom prévisualise les dimensions, se sauvegarde et s’annule en une seule fois", async () => {
  window.PointerEvent ??= window.MouseEvent;
  const { dialog, click } = await openBoard(await mount());
  click("Utiliser cette trame");
  click("Cadrer toute la trame");
  click("Zoomer");
  const corner = dialog.getByTitle("Redimensionner la carte · Coin supérieur gauche");
  const card = dialog.getByRole("button", { name: "Carte · La promesse" }).closest("[data-beat]");
  const start = { button: 0, clientX: 200, clientY: 200 };
  const end = { clientX: 100, clientY: 125 };
  fireEvent.pointerDown(corner, start);
  fireEvent.pointerMove(corner, end);
  expect(dialog.getByText("292 × 194 px")).toBeTruthy();
  expect(card.style.left).toBe("-80px");
  fireEvent.pointerCancel(corner);
  expect(card.style.width).toBe("212px");
  fireEvent.pointerDown(corner, start);
  fireEvent.pointerMove(corner, { clientX: 150, clientY: 185 });
  fireEvent.pointerMove(corner, end);
  fireEvent.pointerUp(corner, end);
  fireEvent.click(dialog.getByText("Taille de la carte"));
  expect(dialog.getByLabelText("Largeur de la carte").value).toBe("292");
  expect(dialog.getByLabelText("Hauteur de la carte").value).toBe("194");
  await waitFor(async () => {
    const { beats, links } = (await readDraft(currentDraftKey)).comic.plot;
    expect(beats[0]).toMatchObject({ x: -80, y: -60, width: 292, height: 194 });
    expect(links).toHaveLength(4);
  });
  click("Annuler");
  expect(card.style.width).toBe("212px");
  expect(card.style.left).toBe("0px");
  click("Rétablir");
  expect(card.style.height).toBe("194px");
  click("Rétablir la taille par défaut");
  expect(card.style.height).toBe("134px");
  expect(card.style.width).toBe("212px");
});

test("les champs de taille d’une carte de série restent indépendants et respectent les limites", async () => {
  const { dialog, click, tab } = await openBoard(await mount());
  tab("Série");
  click("Utiliser cette trame");
  fireEvent.click(dialog.getByText("Taille de la carte"));
  for (const [dimension, value] of [["Largeur", "345"], ["Hauteur", "5"]]) {
    const input = dialog.getByLabelText(dimension + " de la carte");
    input.focus();
    fireEvent.input(input, { target: { value } });
    fireEvent.keyUp(input, { key: "End" });
    fireEvent.blur(input);
  }
  await waitFor(async () => {
    const { beats } = (await readDraft(currentDraftKey)).comic.seriesPlot;
    expect(beats[0]).toMatchObject({ width: 345, height: 110 });
    expect(beats[1].width).toBeUndefined();
  });
});
