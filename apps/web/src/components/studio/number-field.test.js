import { expect, test } from "bun:test";
import { fireEvent } from "@testing-library/react/pure";
import { moveBubbleTail } from "@/lib/comic/bubbles/tail-edit";
import { flattenLayers } from "@/lib/comic/layer-stack";
import { newPage, newPanel } from "@/lib/comic/model";
import { currentDraftKey, writeDraft } from "@/lib/comic/storage";
import { studio } from "./bubbles/bubble-test-utils";
import { mount, setupProjectTabs } from "./projects/project-tabs-test-utils";

setupProjectTabs();

function pointer(field, type, clientX, { shiftKey = false, ...overrides } = {}) {
  field.setPointerCapture ??= () => {};
  const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX, shiftKey });
  fireEvent(field, Object.assign(event, { pointerId: 1, pointerType: "mouse", isPrimary: true, ...overrides }));
}

function typeNumber(field, value) {
  fireEvent.input(field, { target: { value } });
  fireEvent.keyUp(field, { key: "End" });
}

test("les propriétés prévisualisent les deux cases, et une annulation restaure le groupe entier", async () => {
  const page = newPage("Ouverture");
  page.layers = [20, 130].map((x) => newPanel(page, { x, y: 30, width: 90, height: 100 }));
  await writeDraft(currentDraftKey, { draftKey: crypto.randomUUID(), comic: { title: "L’orage", pages: [page] } });
  const { ui, button, painted } = await studio();
  fireEvent.keyDown(window, { key: "a", ctrlKey: true });
  expect(ui.getByLabelText("Largeur").value).toBe("200");
  fireEvent.keyDown(window, { key: "g", ctrlKey: true });
  expect(button("Renommer le groupe · Groupe 1")).toBeTruthy();
  const width = ui.getByLabelText("Largeur");
  pointer(width, "pointerdown", 10);
  pointer(width, "pointermove", 113);
  pointer(width, "pointermove", 213);
  const [left, right] = flattenLayers(painted());
  expect(left.x).toBeCloseTo(20);
  expect(right.x).toBeCloseTo(240);
  pointer(width, "pointerup", 213);
  expect(ui.getByLabelText("Hauteur").value).toBe("200");
  fireEvent.click(button("Annuler"));
  expect(painted()[0].layers).toEqual(page.layers);
  fireEvent.click(button("Pivoter de 90° à droite"));
  expect(painted()[0].layers.map(({ rotation }) => rotation)).toEqual([90, 90]);
  expect(ui.getByLabelText("Rotation en degrés").value).toBe("90");
  expect(ui.getByText("200 × 100 px")).toBeTruthy();
});

test("glisser l’attache prévisualise la queue entière et chaque réplique garde sa taille", async () => {
  window.PointerEvent ??= window.MouseEvent;
  const { ui, button, painted } = await studio();
  fireEvent.click(button("Ajouter une bulle"));
  fireEvent.click(button("Double"));
  fireEvent.click(ui.getByRole("checkbox", { name: "Tailles indépendantes" }));
  const [original] = painted();
  const anchor = ui.getByLabelText("Position de l’attache");
  pointer(anchor, "pointerdown", 10);
  pointer(anchor, "pointermove", 23);
  const expected = moveBubbleTail(original, { tailPosition: original.bubbleStyle.tailPosition + 10 });
  expect(painted()[0].bubbleStyle).toEqual(expected);
  pointer(anchor, "pointerup", 23);
  expect(painted()[0].bubbleStyle).toEqual(expected);
  const size = ui.getByLabelText("Taille maximale du texte · Bulle de gauche");
  pointer(size, "pointerdown", 10);
  pointer(size, "pointermove", 18);
  expect(painted()[0]).toMatchObject({ fontSize: original.fontSize, secondFontSize: original.secondFontSize + 5 });
  pointer(size, "pointercancel", 18);
  expect(painted()[0].secondFontSize).toBe(original.secondFontSize);
  fireEvent.click(button("Annuler"));
  expect(painted()).toEqual([original]);
});

test("glisser modifie la planche en direct et ne crée qu’une étape d’annulation", async () => {
  const { ui, button } = await mount();
  const field = ui.getByLabelText("Largeur de la page");
  const canvas = ui.getByRole("img", { name: "Planche Ouverture" });
  const width = canvas.width;
  pointer(field, "pointerdown", 100);
  pointer(field, "pointermove", 132);
  expect(field.valueAsNumber).toBeGreaterThan(width);
  expect(canvas.width).toBe(field.valueAsNumber);
  pointer(field, "pointermove", 60);
  const result = field.valueAsNumber;
  expect(result).toBeLessThan(width);
  expect(button("Annuler").disabled).toBe(true);
  pointer(field, "pointerup", 60);
  expect(canvas.width).toBe(result);
  expect(document.activeElement).not.toBe(field);
  fireEvent.click(button("Annuler"));
  expect(canvas.width).toBe(width);
  expect(button("Annuler").disabled).toBe(true);
  fireEvent.click(button("Rétablir"));
  expect(field.valueAsNumber).toBe(result);
});

test("un clic avec un léger mouvement conserve la saisie au clavier et ses limites", async () => {
  const { ui, button } = await mount();
  const field = ui.getByLabelText("Hauteur de la page");
  const height = field.value;
  pointer(field, "pointerdown", 100);
  pointer(field, "pointermove", 102);
  pointer(field, "pointerup", 102);
  expect(document.activeElement).toBe(field);
  expect(field.value).toBe(height);
  typeNumber(field, "900");
  fireEvent.keyDown(field, { key: "Escape" });
  expect(field.value).toBe(height);
  expect(button("Annuler").disabled).toBe(true);
  typeNumber(field, "10000");
  fireEvent.keyDown(field, { key: "Enter" });
  expect(field.value).toBe(field.max);
  fireEvent.click(button("Annuler"));
  expect(field.value).toBe(height);
});

test("Maj change le pas en plein glissement sans recalculer la distance déjà parcourue", async () => {
  const { ui, button } = await mount();
  const field = ui.getByLabelText("Largeur de la page");
  const width = field.valueAsNumber;
  pointer(field, "pointerdown", 100);
  pointer(field, "pointermove", 108);
  expect(field.valueAsNumber).toBe(width + 5);
  pointer(field, "pointermove", 108, { shiftKey: true });
  expect(field.valueAsNumber).toBe(width + 5);
  pointer(field, "pointermove", 109, { shiftKey: true });
  expect(field.valueAsNumber).toBe(width + 15);
  pointer(field, "pointermove", 107, { shiftKey: true });
  expect(field.valueAsNumber).toBe(width - 5);
  pointer(field, "pointermove", 106);
  pointer(field, "pointerup", 106);
  expect(field.valueAsNumber).toBe(width - 6);
  fireEvent.click(button("Annuler"));
  expect(field.valueAsNumber).toBe(width);
  expect(button("Annuler").disabled).toBe(true);
});

test("Maj dès le clic conserve le seuil et les limites des pourcentages", async () => {
  const { ui, button } = await mount();
  fireEvent.click(button("Ajouter un texte"));
  const field = ui.getByLabelText("Opacité en pourcentage");
  const shift = { shiftKey: true };
  pointer(field, "pointerdown", 100, shift);
  pointer(field, "pointermove", 98, shift);
  expect(field.value).toBe("100");
  pointer(field, "pointermove", 96, shift);
  expect(field.value).toBe("90");
  pointer(field, "pointermove", 70, shift);
  expect(field.value).toBe("0");
  pointer(field, "pointermove", 71, shift);
  pointer(field, "pointerup", 71, shift);
  expect(field.value).toBe("10");
});

test("les pourcentages respectent les bornes et le curseur suit le glissement", async () => {
  const { ui, button } = await mount();
  fireEvent.click(button("Ajouter un texte"));
  const field = ui.getByLabelText("Opacité en pourcentage");
  const slider = ui.getByLabelText("Opacité");
  pointer(field, "pointerdown", 200);
  pointer(field, "pointermove", 30);
  expect(field.value).toBe("0");
  expect(slider.getAttribute("aria-valuenow")).toBe("0");
  pointer(field, "pointermove", 40);
  expect(field.valueAsNumber).toBeGreaterThan(0);
  pointer(field, "pointermove", 230);
  expect(field.value).toBe("100");
  pointer(field, "pointermove", 152);
  const opacity = field.value;
  expect(slider.getAttribute("aria-valuenow")).toBe(opacity);
  pointer(field, "pointerup", 152);
  expect(field.value).toBe(opacity);
  fireEvent.click(button("Annuler"));
  expect(field.value).toBe("100");
});

test("l’aperçu du calque disparaît en cas d’annulation, même si le pointeur est perdu", async () => {
  const { ui, button } = await mount();
  fireEvent.click(button("Ajouter un texte"));
  const field = ui.getByLabelText("Position X");
  const selection = ui.getByTitle("Faire pivoter le calque").parentElement;
  const x = field.value;
  const left = selection.style.left;
  for (const reason of ["Escape", "pointercancel", "lostpointercapture"]) {
    pointer(field, "pointerdown", 100);
    pointer(field, "pointermove", 125, { pointerId: 2 });
    expect(field.value).toBe(x);
    pointer(field, "pointermove", 125);
    expect(selection.style.left).not.toBe(left);
    if (reason === "Escape") fireEvent.keyDown(field, { key: reason });
    else pointer(field, reason, 125);
    pointer(field, "pointerup", 125);
    expect(field.value).toBe(x);
    expect(selection.style.left).toBe(left);
  }
  fireEvent.click(button("Annuler"));
  expect(ui.queryByLabelText("Position X")).toBeNull();
});

test("glisser à partir d’une saisie en cours valide uniquement le résultat", async () => {
  const { ui, button } = await mount();
  const field = ui.getByLabelText("Largeur de la page");
  const initial = field.value;
  pointer(field, "pointerdown", 50);
  pointer(field, "pointerup", 50);
  typeNumber(field, "550");
  pointer(field, "pointerdown", 50);
  pointer(field, "pointermove", 54);
  pointer(field, "pointerup", 54);
  expect(field.value).toBe("551");
  fireEvent.click(button("Annuler"));
  expect(field.value).toBe(initial);
  expect(button("Annuler").disabled).toBe(true);
});

test("les mouvements tactiles et les champs verrouillés ne déclenchent pas de glissement", async () => {
  const { ui, button } = await mount();
  fireEvent.click(button("Ajouter un texte"));
  const field = ui.getByLabelText("Rotation en degrés");
  for (const type of ["pointerdown", "pointermove", "pointerup"]) {
    pointer(field, type, type === "pointerdown" ? 20 : 80, { pointerType: "touch" });
  }
  expect(field.value).toBe("0");
  fireEvent.click(ui.getAllByRole("button", { name: "Verrouiller · Texte" })[0]);
  expect(field.disabled).toBe(true);
  pointer(field, "pointerdown", 60);
  pointer(field, "pointermove", 4);
  expect(field.value).toBe("0");
  pointer(field, "pointerup", 4);
  expect(field.value).toBe("0");
});
