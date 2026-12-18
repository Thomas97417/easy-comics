import { expect, spyOn, test } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react/pure";
import * as paint from "@/lib/comic/paint";
import { mount, setupProjectTabs } from "../projects/project-tabs-test-utils";

setupProjectTabs();

async function studio() {
  let layers;
  spyOn(paint, "paintPage").mockImplementation((canvas, page) => {
    if (canvas.getAttribute("aria-label") === "Planche Ouverture") layers = page.layers;
    return true;
  });
  const { ui, button } = await mount();
  const canvas = ui.getByRole("img", { name: "Planche Ouverture" });
  return { ui, button, canvas, painted: () => layers };
}

test("les modèles habillent la bulle sélectionnée sans toucher au dialogue ni à l’historique", async () => {
  const { button, canvas, painted } = await studio();
  fireEvent.click(button("Ajouter une bulle"));
  const [original] = painted();
  const thought = button("Pensée");
  const shout = button("Cri");
  const handles = () => canvas.parentElement.querySelector("[data-tail-handle]");
  expect(handles()).toBeTruthy();
  fireEvent.pointerOver(thought);
  expect(painted()[0]).toMatchObject({ ...original, fill: "#f4efff", bubbleStyle: { shape: "cloud" } });
  expect(handles()).toBeNull();
  expect(thought.getAttribute("aria-pressed")).toBe("false");
  fireEvent.pointerOut(thought);
  expect(painted()).toEqual([original]);
  expect(handles()).toBeTruthy();
  fireEvent.pointerOver(shout);
  expect(painted()[0].bubbleStyle.shape).toBe("burst");
  fireEvent.keyDown(window, { key: "Escape" });
  expect(painted()).toEqual([original]);
  expect(handles()).toBeTruthy();
  fireEvent.pointerOver(thought);
  fireEvent.click(thought);
  fireEvent.pointerOut(thought);
  expect(painted()[0].bubbleStyle.shape).toBe("cloud");
  expect(button("Pensée").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Annuler"));
  expect(painted()).toEqual([original]);
  fireEvent.click(button("Annuler"));
  expect(painted()).toEqual([]);
});

test("les flèches parcourent les modèles sans déplacer la bulle", async () => {
  const { button, painted } = await studio();
  fireEvent.click(button("Ajouter une bulle"));
  const [original] = painted();
  fireEvent.keyDown(button("Dialogue"), { key: "ArrowRight" });
  expect(document.activeElement).toBe(button("Pensée"));
  expect(painted()[0].bubbleStyle.shape).toBe("cloud");
  fireEvent.keyDown(button("Pensée"), { key: "ArrowDown" });
  expect(document.activeElement).toBe(button("Radio"));
  expect(painted()[0].bubbleStyle.tailShape).toBe("lightning");
  fireEvent.keyDown(button("Radio"), { key: "Escape" });
  expect(painted()).toEqual([original]);
  fireEvent.click(button("Annuler"));
  expect(painted()).toEqual([]);
});

test("le menu d’ajout montre la future bulle sans créer de calque avant validation", async () => {
  const { button, canvas, painted, ui } = await studio();
  // À 50 %, le centre de la planche est masqué par le menu.
  const board = canvas.parentElement;
  board.getBoundingClientRect = () => new window.DOMRect(0, 100, canvas.width / 2, canvas.height / 2);
  board.closest(".studio-scroll-area").getBoundingClientRect = () => new window.DOMRect(0, 80, canvas.width, 500);
  const open = async () => {
    fireEvent.mouseDown(button("Choisir un modèle de bulle"), { button: 0 });
    const menu = await ui.findByRole("menu");
    menu.getBoundingClientRect = () => new window.DOMRect(250, 312, 160, 230);
    return menu;
  };
  const menu = await open();
  const radio = ui.getByRole("menuitem", { name: "Radio" });
  fireEvent.pointerOver(radio);
  const [preview] = painted();
  expect(preview).toMatchObject({ text: "Allô ?", bubbleStyle: { tailShape: "lightning" } });
  expect(100 + (preview.y + preview.height) / 2).toBeLessThan(menu.getBoundingClientRect().top);
  expect(canvas.parentElement.querySelector("[data-layer-id]")).toBeNull();
  fireEvent.keyDown(menu, { key: "Escape" });
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
  expect(painted()).toEqual([]);
  expect(button("Annuler").disabled).toBe(true);
  await open();
  const choice = ui.getByRole("menuitem", { name: "Radio" });
  fireEvent.pointerOver(choice);
  fireEvent.click(choice);
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
  expect(painted()).toEqual([{ ...preview, id: expect.any(String) }]);
  fireEvent.click(button("Annuler"));
  expect(painted()).toEqual([]);
});

test("les tailles indépendantes suivent les répliques et peuvent être réunies ou annulées", async () => {
  window.PointerEvent ??= window.MouseEvent;
  const { button, painted, ui } = await studio();
  fireEvent.click(button("Ajouter une bulle"));
  fireEvent.click(button("Double"));
  const [original] = painted();
  const common = () => ui.queryByRole("spinbutton", { name: "Taille maximale du texte" });
  const separate = () => ui.getByRole("checkbox", { name: "Tailles indépendantes" });
  const input = (side) => ui.getByRole("spinbutton", { name: "Taille maximale du texte · Bulle de " + side });
  function resize(side, value) {
    const field = input(side);
    fireEvent.focus(field);
    fireEvent.input(field, { target: { value } });
    fireEvent.keyUp(field, { key: value.at(-1) });
    fireEvent.blur(field);
  }
  expect(common().valueAsNumber).toBe(original.fontSize);
  fireEvent.click(separate());
  expect(common()).toBeNull();
  expect(input("gauche").valueAsNumber).toBe(original.fontSize);
  resize("droite", "28");
  expect(painted()[0]).toMatchObject({ fontSize: 28, secondFontSize: original.fontSize });
  resize("gauche", "14");
  expect(painted()[0]).toMatchObject({ fontSize: 28, secondFontSize: 14, text: original.text });
  fireEvent.mouseDown(button("Sens de lecture"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Gauche puis droite" }));
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
  expect(input("gauche").valueAsNumber).toBe(28);
  expect(input("droite").valueAsNumber).toBe(14);
  fireEvent.click(separate());
  expect(common().valueAsNumber).toBe(28);
  expect(painted()[0].secondFontSize).toBeUndefined();
  fireEvent.click(button("Annuler"));
  expect(input("droite").valueAsNumber).toBe(14);
});

test("redimensionner une réplique donne un aperçu, peut être annulé et conserve le sens de lecture", async () => {
  const { button, canvas, painted, ui } = await studio();
  fireEvent.mouseDown(button(/^Zoom à/), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "100 %" }));
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
  fireEvent.click(button("Ajouter une bulle"));
  fireEvent.click(button("Double"));
  const [original] = painted();
  const grip = canvas.parentElement.querySelector('[data-lobe-handle="1"]:not(.invisible)');
  grip.setPointerCapture = () => {};
  function pointer(type, clientX) {
    const event = new window.MouseEvent(type, { bubbles: true, clientX, clientY: 100 });
    fireEvent(grip, Object.assign(event, { pointerId: 1, isPrimary: true }));
  }
  pointer("pointerdown", 100);
  pointer("pointermove", 84);
  expect(painted()[0].bubbleStyle.lobes).toHaveLength(2);
  pointer("pointercancel", 84);
  expect(painted()).toEqual([original]);
  pointer("pointerdown", 100);
  pointer("pointermove", 94);
  pointer("pointermove", 82);
  pointer("pointerup", 82);
  const [resized] = painted();
  const [first, second] = resized.bubbleStyle.lobes;
  expect(first.width).not.toBeCloseTo(second.width);
  fireEvent.mouseDown(button("Sens de lecture"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Gauche puis droite" }));
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
  expect(painted()[0].bubbleStyle.lobes).toEqual([second, first]);
  fireEvent.click(button("Annuler"));
  expect(painted()).toEqual([resized]);
  fireEvent.click(button("Annuler"));
  expect(painted()).toEqual([original]);
});

test("une double bulle garde ses deux répliques pendant la saisie et les changements de modèle", async () => {
  const { button, painted, ui } = await studio();
  fireEvent.click(button("Ajouter une bulle"));
  const [original] = painted();
  fireEvent.pointerOver(button("Double"));
  expect(painted()[0]).toMatchObject({ text: original.text, width: original.width, bubbleStyle: { shape: "double" } });
  fireEvent.click(button("Double"));
  const right = ui.getByRole("textbox", { name: "Bulle de droite" });
  const left = ui.getByRole("textbox", { name: "Bulle de gauche" });
  expect([right.value, left.value].join(" ")).toBe(original.text);
  const first = "Je pensais…\n\nEnfin, bref.";
  function type(input, value) {
    fireEvent.focus(input);
    fireEvent.input(input, { target: { value } });
    fireEvent.keyUp(input, { key: value.at(-1) });
  }
  type(right, first);
  expect(painted()[0].text).toBe(first + "\n\n" + left.value);
  fireEvent.blur(right);
  type(left, "Dis-moi !");
  fireEvent.blur(left);
  const edited = painted()[0];
  expect(edited.text).toBe(first + "\n\nDis-moi !");
  expect(edited.dialogueBreak).toBe(first.length);
  type(right, "Non");
  fireEvent.keyDown(right, { key: "Escape" });
  expect(painted()[0]).toEqual(edited);
  fireEvent.mouseDown(button("Sens de lecture"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Gauche puis droite" }));
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
  expect(painted()[0].bubbleStyle.firstLobe).toBe("left");
  expect(ui.getByRole("textbox", { name: "Bulle de gauche" }).value).toBe(first);
  fireEvent.pointerOver(button("Crayon"));
  expect(painted()[0].bubbleStyle.outline).toBe("pencil");
  expect(painted()[0].text).toBe(edited.text);
  fireEvent.pointerOut(button("Crayon"));
  fireEvent.click(button("Manga"));
  expect(ui.getByRole("textbox", { name: "Contenu du texte" }).value).toBe(edited.text);
  fireEvent.click(button("Annuler"));
  expect(ui.getByRole("textbox", { name: "Bulle de droite" }).value).toBe("Dis-moi !");
});
