import { expect, test } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react/pure";
import { currentDraftKey, readDraft } from "@/lib/comic/storage";
import { mount, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openBoard } from "./board-test-utils";

setupProjectTabs();

async function setup(series = false) {
  window.PointerEvent ??= window.MouseEvent;
  const { dialog, click, tab } = await openBoard(await mount());
  if (series) tab("Série");
  click("Utiliser cette trame");
  click("Cadrer toute la trame");
  const canvas = dialog.getByRole("group", { name: "Trame narrative" });
  const cards = dialog.getAllByRole("button", { name: /^Carte ·/ });
  const selected = () => cards.map(card => card.getAttribute("aria-pressed") === "true");
  const positions = () => cards.map(card => {
    const { left, top } = card.closest("[data-beat]").style;
    return [parseFloat(left), parseFloat(top)];
  });
  return { dialog, click, canvas, cards, selected, positions };
}

const start = { button: 0, clientX: 100, clientY: 100 };
const original = [[0, 0], [316, 0], [316, 202], [632, 0]];

test("Maj, Cmd ou Ctrl modifient la sélection sans perdre l’inspecteur individuel ni les raccourcis de saisie", async () => {
  const { dialog, canvas, cards, selected } = await setup();
  fireEvent.click(cards[1], { shiftKey: true });
  expect(selected()).toEqual([true, true, false, false]);
  expect(dialog.getByText("2 cartes sélectionnées")).toBeTruthy();
  expect(dialog.queryByTitle(/Redimensionner la carte/)).toBeNull();
  fireEvent.click(cards[2], { ctrlKey: true });
  fireEvent.click(cards[0], { metaKey: true });
  expect(selected()).toEqual([false, true, true, false]);
  fireEvent.click(cards[1], { shiftKey: true });
  expect(selected()).toEqual([false, false, true, false]);
  const width = dialog.getByLabelText("Largeur de la carte");
  width.focus();
  fireEvent.keyDown(width, { key: "a", ctrlKey: true });
  expect(selected()).toEqual([false, false, true, false]);
  cards[2].focus();
  fireEvent.keyDown(cards[2], { key: "a", metaKey: true });
  expect(selected()).toEqual([true, true, true, true]);
  fireEvent.keyDown(canvas, { key: "Escape" });
  expect(selected()).toEqual([false, false, false, false]);
  expect(dialog.getByRole("group", { name: "Trame narrative" })).toBeTruthy();
});

test("sous zoom, le centre du groupe s’aimante, les deux cartes se sauvegardent et s’annulent ensemble", async () => {
  const { cards, canvas, positions, selected, click } = await setup();
  fireEvent.click(cards[1], { shiftKey: true });
  click("Zoomer");
  const end = { clientX: 162, clientY: 350 };
  fireEvent.pointerDown(cards[1], start);
  fireEvent.pointerMove(cards[1], end);
  const aligned = [[52, 202], [368, 202], ...original.slice(2)];
  expect(positions()).toEqual(aligned);
  expect(canvas.querySelector('[data-selection="cards"]').style.width).toBe("660px");
  expect(canvas.querySelector('[data-alignment="x"]').style.left).toBe("394.5px");
  fireEvent.pointerMove(cards[1], { ...end, altKey: true });
  expect(positions().slice(0, 2)).toEqual([[50, 200], [366, 200]]);
  expect(canvas.querySelector("[data-alignment]")).toBeNull();
  fireEvent.pointerCancel(cards[1]);
  expect(positions()).toEqual(original);
  fireEvent.pointerDown(cards[1], start);
  fireEvent.pointerMove(cards[1], end);
  fireEvent.keyDown(cards[1], { key: "Escape" });
  fireEvent.pointerUp(cards[1], end);
  expect(positions()).toEqual(original);
  expect(selected()).toEqual([true, true, false, false]);
  expect(canvas.querySelector("[data-alignment]")).toBeNull();
  fireEvent.pointerDown(cards[0], start);
  fireEvent.pointerMove(cards[0], end);
  fireEvent.pointerUp(cards[0], end);
  fireEvent.click(cards[0], { detail: 1 });
  expect(selected()).toEqual([true, true, false, false]);
  expect(positions()).toEqual(aligned);
  expect(canvas.querySelector("[data-alignment]")).toBeNull();
  await waitFor(async () => {
    const { beats, links } = (await readDraft(currentDraftKey)).comic.plot;
    expect(beats.map(b => [b.x, b.y])).toEqual(aligned);
    expect(links).toHaveLength(4);
  });
  click("Annuler");
  expect(positions()).toEqual(original);
  click("Rétablir");
  expect(positions()).toEqual(aligned);
});

test("dans une série, le rectangle suit le panoramique, se cumule avec Maj et s’annule sans modifier la trame", async () => {
  const { click, canvas, cards, selected, positions, dialog } = await setup(true);
  canvas.getBoundingClientRect = () => ({ left: 20, top: 40 });
  const drag = (target, from, to, cancel = false) => {
    fireEvent.pointerDown(target, { button: 0, ...from });
    fireEvent.pointerMove(target, to);
    if (cancel) fireEvent.pointerCancel(target);
    else fireEvent.pointerUp(target, to);
  };
  drag(canvas, start, { clientX: 150, clientY: 150 });
  click("Sélection multiple");
  const from = { clientX: 620, clientY: 460 }, to = { clientX: 580, clientY: 180 };
  drag(canvas, from, to, true);
  expect(selected()).toEqual([true, false, false, false]);
  drag(canvas, from, to);
  expect(selected()).toEqual([false, true, true, false]);
  click("Sélection multiple");
  drag(canvas, { clientX: 40, clientY: 60, shiftKey: true }, { clientX: 150, clientY: 180 });
  expect(selected()).toEqual([true, true, true, false]);
  drag(cards[2], start, { clientX: 146, clientY: 135 });
  expect(positions()).toEqual([[46, 35], [362, 35], [362, 237], [632, 0]]);
  click("Annuler");
  expect(positions()).toEqual(original);
  fireEvent.pointerDown(canvas, start);
  fireEvent.pointerUp(canvas, start);
  fireEvent.click(canvas);
  expect(selected()).toEqual([false, false, false, false]);
  drag(cards[0], start, { clientX: 142, clientY: 120 });
  expect(selected()).toEqual([true, false, false, false]);
  expect(dialog.getByRole("button", { name: "Déplier · Détails de la carte", expanded: false })).toBeTruthy();
});
