import { expect, mock, test } from "bun:test";
import { fireEvent, render } from "@testing-library/react/pure";
import { createElement } from "react";
import { newPage, newPanel } from "@/lib/comic/model";
import { setupProjectDom } from "../projects/project-tabs-test-utils";
import { CreationDialog } from "./creation-dialog";

setupProjectDom();

function mountCuts() {
  window.PointerEvent = window.MouseEvent;
  const page = newPage("Planche");
  const frame = newPanel(page, { x: 0, y: 0, width: 400, height: 200 });
  page.layers = [frame];
  const editor = { frame, page, canEditFrame: true, cutPanel: mock() };
  const close = mock();
  const ui = render(createElement(CreationDialog, { tool: "cut", editor, close }));
  const area = ui.getByRole("group", { name: "Aperçu des coupes" });
  area.setPointerCapture = () => {};
  area.getBoundingClientRect = () => new window.DOMRect(0, 0, 400, 200);
  const button = (name) => ui.getByRole("button", { name });
  const click = (name) => fireEvent.click(button(name));
  function pointer(type, clientX, clientY, altKey = false, target = area) {
    const event = new window.MouseEvent("pointer" + type, { bubbles: true, clientX, clientY, altKey });
    fireEvent(target, Object.assign(event, { pointerId: 1, isPrimary: true }));
  }
  return { ui, editor, close, button, click, pointer };
}

test("le bouton + sélectionne chaque nouvelle coupe et les modèles préservent les précédentes", () => {
  const { editor, button, click } = mountCuts();
  click("Ajouter une coupe");
  expect(button("Coupe 2").getAttribute("aria-pressed")).toBe("true");
  expect(button("Découper en 3 cases").disabled).toBe(false);
  click("Horizontale");
  expect(button("Découper en 4 cases").disabled).toBe(false);
  click("Coupe 1");
  click("Ajouter une coupe");
  expect(button("Coupe 3").getAttribute("aria-pressed")).toBe("true");
  expect(button("Coupe 1").getAttribute("aria-pressed")).toBe("false");
  click("Découper en 6 cases");
  const [lines] = editor.cutPanel.mock.calls[0];
  expect(editor.cutPanel.mock.calls[0][2]).toBe(true);
  expect(lines).toHaveLength(3);
  expect(lines[0]).toEqual({ from: { x: 0.5, y: 0 }, to: { x: 0.5, y: 1 }, gap: 16 });
  expect(lines[1]).toEqual({ from: { x: 1, y: 0.5 }, to: { x: 0, y: 0.5 }, gap: 16 });
});

test("le groupement est actif par défaut et peut être désactivé pour la découpe", () => {
  const { ui, editor, click } = mountCuts();
  const toggle = ui.getByRole("switch", { name: "Grouper les cases après la découpe" });
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  fireEvent.click(toggle);
  click("Découper en 2 cases");
  expect(editor.cutPanel.mock.calls[0][2]).toBe(false);
});

test("le bouton + permet de recréer la première coupe après suppression", () => {
  const { button, click } = mountCuts();
  click("Supprimer la coupe sélectionnée");
  click("Ajouter une coupe");
  expect(button("Coupe 1").getAttribute("aria-pressed")).toBe("true");
  expect(button("Découper en 2 cases").disabled).toBe(false);
});

test("les coupes restent modifiables dans l’aperçu jusqu’à la validation du lot", () => {
  const { ui, editor, close, button, click, pointer } = mountCuts();
  click("Parallèle");
  click("Perpendiculaire");
  expect(button("Découper en 6 cases").disabled).toBe(false);
  click("Verticale");
  expect(ui.getByRole("alert").textContent).toContain("Écartez");
  expect(button("Découper").disabled).toBe(true);
  expect(button("Ajouter une coupe").disabled).toBe(true);
  click("Supprimer la coupe sélectionnée");
  pointer("down", 10, 90);
  pointer("move", 390, 95);
  expect(ui.getByRole("status").textContent).toContain("Perpendiculaire à la coupe 1");
  pointer("up", 390, 95);
  expect(ui.queryByRole("status")).toBeNull();
  expect(editor.cutPanel).not.toHaveBeenCalled();
  click("Découper en 6 cases");
  expect(editor.cutPanel).toHaveBeenCalledTimes(1);
  const [lines] = editor.cutPanel.mock.calls[0];
  expect(lines).toHaveLength(3);
  expect(lines[2].from.y).toBe(lines[2].to.y);
  expect(lines.every((line) => line.gap === 16)).toBe(true);
  expect(close).toHaveBeenCalledWith(true);
});

test("l’annulation du geste restaure les traits et Alt permet de désactiver les guides", () => {
  const { ui, editor, click, pointer, button } = mountCuts();
  pointer("down", 95, 10);
  pointer("move", 98, 190);
  expect(ui.getByRole("status").textContent).toBe("Parallèle à la coupe 1");
  pointer("cancel", 98, 190);
  expect(button("Découper en 2 cases").disabled).toBe(false);
  pointer("down", 95, 10);
  pointer("move", 98, 190, true);
  expect(ui.queryByRole("status")).toBeNull();
  pointer("up", 98, 190, true);
  fireEvent.click(ui.getByRole("switch", { name: "Guides intelligents" }));
  pointer("down", 98, 190, false, button("Déplacer le point 2"));
  pointer("move", 99, 185);
  expect(ui.queryByRole("status")).toBeNull();
  pointer("up", 99, 185);
  click("Découper en 3 cases");
  const [lines] = editor.cutPanel.mock.calls[0];
  const { from, to } = lines[1];
  // The committed line runs to the frame edges through both freehand points.
  expect(from.x + (to.x - from.x) * 10 / 200).toBeCloseTo(95 / 400, 8);
  expect(from.x + (to.x - from.x) * 185 / 200).toBeCloseTo(99 / 400, 8);
});

test("arrêter la coupe sur la séparation puis tirer la poignée au-delà et revenir", () => {
  const { ui, editor, click, pointer, button } = mountCuts();
  pointer("down", 370, 100);
  pointer("move", 197, 102);
  expect(ui.getByRole("status").textContent).toBe("Arrêt sur la coupe 1");
  pointer("up", 197, 102);
  expect(button("Découper en 3 cases").disabled).toBe(false);
  pointer("down", 200, 100, false, button("Déplacer le point 2"));
  pointer("move", 100, 100);
  expect(button("Découper en 4 cases").disabled).toBe(false);
  pointer("move", 200, 100);
  pointer("up", 200, 100);
  click("Découper en 3 cases");
  const [lines] = editor.cutPanel.mock.calls[0];
  expect(lines[1]).toEqual({ from: { x: 1, y: 0.5 }, to: { x: 0.5, y: 0.5 }, gap: 16 });
});

test("déplacer un trait conserve le nombre de coupes, supprimer le dernier permet de repartir à zéro", () => {
  const { ui, editor, click, pointer, button } = mountCuts();
  const stroke = ui.getByRole("group", { name: "Aperçu des coupes" }).querySelector('polyline[pointer-events="stroke"]');
  pointer("down", 200, 100, false, stroke);
  pointer("move", 136, 95);
  expect(ui.getByRole("status").textContent).toBe("Premier tiers");
  pointer("up", 136, 95);
  expect(button("Découper en 2 cases").disabled).toBe(false);
  click("Supprimer la coupe sélectionnée");
  expect(button("Découper").disabled).toBe(true);
  pointer("down", 5, 120);
  pointer("move", 390, 118);
  expect(ui.getByRole("status").textContent).toBe("Horizontale");
  pointer("up", 390, 118);
  click("Découper en 2 cases");
  const [lines] = editor.cutPanel.mock.calls[0];
  expect(lines).toHaveLength(1);
  expect(lines[0].to.y).toBe(0.6);
});
