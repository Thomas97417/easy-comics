import { expect, test } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react/pure";
import { setupProjectTabs } from "../projects/project-tabs-test-utils";
import { studio } from "./bubble-test-utils";

setupProjectTabs();

function pointer(node, type, clientX, clientY) {
  const event = new window.MouseEvent(type, { bubbles: true, clientX, clientY });
  fireEvent(node, Object.assign(event, { pointerId: 1, isPrimary: true }));
}

async function manga() {
  window.Element.prototype.setPointerCapture = () => {};
  const view = await studio();
  const { button, ui } = view;
  fireEvent.mouseDown(button(/^Zoom à/), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "100 %" }));
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
  fireEvent.click(button("Ajouter une bulle"));
  fireEvent.click(button("Manga"));
  return view;
}

test("dessiner, insérer et retirer un point sans supprimer le calque, puis changer d’encre", async () => {
  const { painted, canvas, ui, button } = await manga();
  const [original] = painted();
  fireEvent.click(button("Main levée"));
  const pad = ui.getByLabelText("Dessiner le contour de la bulle");
  pointer(pad, "pointerdown", 100, 100);
  pointer(pad, "pointermove", 300, 100);
  pointer(pad, "pointermove", 300, 350);
  pointer(pad, "pointermove", 100, 350);
  pointer(pad, "pointerup", 100, 100);
  const [drawn] = painted();
  expect(drawn.bubbleStyle.mangaPoints).toHaveLength(4);
  expect(drawn.text).toBe(original.text);
  expect(drawn.opacity).toBe(original.opacity);
  const outline = canvas.parentElement.querySelector("[data-manga-contour]");
  pointer(outline, "pointerdown", 200, 100);
  expect(painted()[0].bubbleStyle.mangaPoints).toHaveLength(5);
  fireEvent.click(button("Créer un angle"));
  expect(painted()[0].bubbleStyle.mangaPoints[1].corner).toBe(true);
  fireEvent.keyDown(window, { key: "Delete" });
  expect(painted()[0].bubbleStyle.mangaPoints).toEqual(drawn.bubbleStyle.mangaPoints);
  fireEvent.keyDown(window, { key: "Escape" });
  expect(canvas.parentElement.querySelector("[data-manga-contour]")).toBeNull();
  fireEvent.pointerOver(button("Crayon"));
  expect(painted()[0].bubbleStyle).toMatchObject({ outline: "pencil", mangaPoints: drawn.bubbleStyle.mangaPoints });
  fireEvent.click(button("Crayon"));
  fireEvent.click(button("Rétablir la forme manga"));
  expect(painted()[0].bubbleStyle.mangaPoints).toBeUndefined();
  fireEvent.click(button("Annuler"));
  expect(painted()[0].bubbleStyle.mangaPoints).toEqual(drawn.bubbleStyle.mangaPoints);
});

test("déformer une bulle existante donne un aperçu et ne crée qu’une étape d’annulation", async () => {
  const { painted, button } = await manga();
  const [before] = painted();
  fireEvent.click(button("Modifier la forme"));
  const handle = button("Point du contour 1");
  pointer(handle, "pointerdown", 400, 250);
  pointer(handle, "pointermove", 450, 250);
  expect(painted()[0].width).toBeGreaterThan(before.width);
  pointer(handle, "pointercancel", 450, 250);
  expect(painted()).toEqual([before]);
  pointer(handle, "pointerdown", 400, 250);
  pointer(handle, "pointermove", 450, 250);
  pointer(handle, "pointermove", 480, 250);
  pointer(handle, "pointerup", 480, 250);
  expect(painted()[0].width).toBeGreaterThan(before.width + 70);
  fireEvent.click(button("Annuler"));
  expect(painted()).toEqual([before]);
});
