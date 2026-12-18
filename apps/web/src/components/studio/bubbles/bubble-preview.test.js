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
