import { expect, test } from "bun:test";
import { fireEvent, within } from "@testing-library/react/pure";
import { readColorPreferences } from "@/lib/comic/color-preferences";
import { fillFrame, newPage, newPanel } from "@/lib/comic/model";
import { currentDraftKey, writeDraft } from "@/lib/comic/storage";
import { studio } from "../bubbles/bubble-test-utils";
import { mount, setupProjectTabs } from "../projects/project-tabs-test-utils";

setupProjectTabs();

function enter(field, value) {
  field.focus();
  fireEvent.input(field, { target: { value } });
  fireEvent.keyUp(field, { key: "End" });
  fireEvent.keyDown(field, { key: "Enter" });
}

test("les réglages se combinent, la comparaison est temporaire et la remise à zéro s’annule", async () => {
  window.PointerEvent ??= window.MouseEvent;
  const page = newPage("Ouverture");
  page.layers = [{ ...fillFrame(newPanel(page), "/comic/decor.webp"), name: "Décor" }];
  await writeDraft(currentDraftKey, { draftKey: crypto.randomUUID(), comic: { title: "L’orage", pages: [page] } });
  const { ui, button, painted } = await studio();
  fireEvent.click(button("Décor"));
  fireEvent.click(button("Réglages de l’image"));
  const contrast = ui.getByLabelText("Valeur · Contraste");
  enter(contrast, "42");
  expect(painted()[0].adjustments).toEqual({ contrast: 42 });
  fireEvent.click(ui.getByRole("switch", { name: "Noir et blanc" }));
  const settings = { contrast: 42, grayscale: true };
  expect(painted()[0].adjustments).toEqual(settings);
  fireEvent.click(button("Original"));
  expect(contrast.disabled).toBe(true);
  expect(painted()[0].adjustments).toBeUndefined();
  fireEvent.click(button("Réglages de l’image"));
  expect(painted()[0].adjustments).toEqual(settings);
  fireEvent.click(button("Réglages de l’image"));
  fireEvent.click(button("Réinitialiser les réglages de l’image"));
  expect(painted()[0].adjustments).toBeUndefined();
  fireEvent.click(button("Annuler"));
  expect(painted()[0].adjustments).toEqual(settings);
  fireEvent.click(button("Annuler"));
  expect(painted()[0].adjustments).toEqual({ contrast: 42 });
  expect(painted()[0].source).toBe(page.layers[0].source);
});

test("une nuance prélevée est réutilisable dans une palette personnelle indépendamment de l’historique", async () => {
  const { ui, button } = await mount();
  const paper = button("Couleur du papier");
  const original = paper.textContent;
  fireEvent.click(paper);
  const picker = within(await ui.findByRole("dialog", { name: "Couleur du papier" }));
  const pick = name => picker.getByRole("button", { name });
  fireEvent.click(pick("Pipette"));
  const area = await ui.findByRole("button", { name: "Prélever une couleur sur la planche" });
  const canvas = area.querySelector("canvas");
  canvas.getBoundingClientRect = () => ({ left: 20, top: 30, width: 500, height: 700 });
  canvas.getContext = () => ({ getImageData: () => ({ data: [1, 154, 222, 255] }) });
  fireEvent.click(area, { detail: 1, clientX: 70, clientY: 100 });
  expect(picker.getByLabelText("Code hexadécimal").value).toBe("#019ade");
  fireEvent.click(pick("Ajouter aux favoris"));
  fireEvent.click(pick("Nouvelle palette"));
  enter(picker.getByLabelText("Nom de la palette"), "Horizon");
  expect(picker.getByRole("combobox", { name: "Palette de couleurs" }).textContent).toContain("Horizon");
  expect(paper.textContent).toBe(original);
  fireEvent.click(pick("Appliquer"));
  expect(paper.textContent).toBe("#019ADE");
  fireEvent.click(button("Annuler"));
  expect(paper.textContent).toBe(original);
  expect(readColorPreferences()).toEqual({
    selected: "Horizon", favorites: ["#019ade"], recent: ["#019ade"],
    palettes: [{ name: "Horizon", colors: ["#019ade"] }],
  });
  expect(readColorPreferences("autre-compte").palettes).toEqual([]);
  fireEvent.click(paper);
  const reopened = within(await ui.findByRole("dialog", { name: "Couleur du papier" }));
  expect(reopened.getByRole("combobox", { name: "Palette de couleurs" }).textContent).toContain("Horizon");
  const palette = within(reopened.getByRole("region", { name: "Palettes de couleurs" }));
  fireEvent.click(palette.getByRole("button", { name: "#019ADE" }));
  expect(reopened.getByLabelText("Code hexadécimal").value).toBe("#019ade");
});

test("changer de palette garde le sélecteur ouvert et ne rajoute aucune ligne au champ de couleur", async () => {
  const { ui, button } = await mount();
  const paper = button("Couleur du papier");
  const field = ui.getByText("Couleur du papier").parentElement;
  const rows = [...field.children];
  fireEvent.click(paper);
  const picker = within(await ui.findByRole("dialog", { name: "Couleur du papier" }));
  const select = picker.getByRole("combobox", { name: "Palette de couleurs" });
  expect(select.textContent).toContain("Comics");
  fireEvent.click(select);
  const manga = await ui.findByRole("option", { name: "Manga" });
  fireEvent.pointerDown(manga);
  fireEvent.click(manga);
  expect(select.textContent).toContain("Manga");
  expect(picker.getByRole("button", { name: "#171717" })).toBeTruthy();
  expect(readColorPreferences().selected).toBe("Manga");
  expect([...field.children]).toEqual(rows);
  expect(paper.getAttribute("aria-expanded")).toBe("true");
});
