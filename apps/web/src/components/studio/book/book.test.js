import { expect, test } from "bun:test";
import { fireEvent, within } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import { currentDraftKey, writeDraft } from "@/lib/comic/storage";
import { mount, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openView } from "../views/view-test-utils";

setupProjectTabs();

test("le chemin de fer ouvre une page, ajoute une planche et le canevas active les deux côtés de la paire", async () => {
  const { ui, button } = await mount();
  fireEvent.click(button("Vue d’ensemble"));
  const grid = within(await ui.findByRole("dialog", { name: "Chemin de fer" }));
  expect(grid.getAllByText("Vide")).toHaveLength(2);
  fireEvent.click(grid.getByRole("button", { name: "Ajouter une page" }));
  expect(grid.getByText("3 pages · 3 vides")).toBeTruthy();
  fireEvent.click(grid.getByRole("button", { name: "Ouvrir Interlude" }));
  expect(ui.getByRole("img", { name: "Planche Interlude" })).toBeTruthy();
  fireEvent.click(button("Afficher en double page"));
  expect(ui.getByRole("img", { name: "Repère de reliure" })).toBeTruthy();
  fireEvent.click(button("Modifier Ouverture"));
  expect(ui.getByRole("img", { name: "Planche Ouverture" })).toBeTruthy();
  expect(button("Modifier Interlude")).toBeTruthy();
  fireEvent.click(button("Double page suivante"));
  expect(ui.getByRole("img", { name: "Planche Page 3" })).toBeTruthy();
  expect(ui.queryByRole("button", { name: "Importer un panorama" })).toBeNull();
  fireEvent.click(button("Double page précédente"));
  expect(button("Importer un panorama")).toBeTruthy();
});

test("le projet manga inverse les paires et la navigation de l’aperçu en préservant la page active", async () => {
  window.PointerEvent ??= window.MouseEvent;
  const pages = ["Prologue", "Départ", "Retour", "Fin"].map(name => newPage(name));
  await writeDraft(currentDraftKey, { draftKey: crypto.randomUUID(), comic: { title: "L’orage", pages } });
  const { ui, button } = await mount();
  fireEvent.mouseDown(button("Projet · L’orage"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Paramètres du projet" }));
  const settings = within(await ui.findByRole("dialog", { name: "Paramètres du projet" }));
  fireEvent.click(settings.getByRole("combobox", { name: "Sens de lecture du projet" }));
  const option = await ui.findByRole("option", { name: "Droite à gauche" });
  fireEvent.pointerDown(option);
  fireEvent.click(option);
  fireEvent.click(settings.getByRole("switch", { name: "Première page seule" }));
  fireEvent.click(settings.getByRole("button", { name: "Fermer" }));
  fireEvent.click(button("Afficher en double page"));
  expect(ui.getByText("Première page seule")).toBeTruthy();
  fireEvent.click(button("Double page suivante"));
  const pair = within(ui.getByRole("group", { name: "Double page" }));
  expect(pair.getAllByRole("button", { name: /Activer/ }).map(b => b.textContent)).toEqual(["Retour", "Départ"]);
  await openView(ui, "Aperçu");
  const preview = within(await ui.findByRole("dialog", { name: "Aperçu de L’orage" }));
  preview.getByRole("region", { name: "Lecteur de bande dessinée" }).getBoundingClientRect = () => ({ bottom: 800 });
  const view = preview.getByRole("region", { name: "Planches" });
  const labels = () => within(view).getAllByRole("img").map(node => node.getAttribute("aria-label"));
  expect(labels()).toEqual(["Retour", "Départ"]);
  fireEvent.keyDown(view, { key: "ArrowLeft" });
  expect(labels()).toEqual(["Fin"]);
  fireEvent.keyDown(view, { key: "ArrowRight" });
  fireEvent.keyDown(view, { key: "ArrowRight" });
  expect(labels()).toEqual(["Prologue"]);
  fireEvent.click(preview.getByRole("button", { name: "Retour à l’atelier" }));
  expect(ui.getByRole("img", { name: "Planche Départ" })).toBeTruthy();
  fireEvent.click(button("Annuler"));
  expect(ui.getByRole("button", { name: "Modifier Prologue" })).toBeTruthy();
});

test("un webtoon garde les séquences verticales et ne propose pas de double page", async () => {
  const page = newPage("Ouverture", { width: 1080, height: 1600 });
  await writeDraft(currentDraftKey, { draftKey: crypto.randomUUID(), comic: { title: "L’orage", pages: [page], webtoon: true } });
  const { ui, button } = await mount();
  expect(ui.queryByRole("button", { name: "Afficher en double page" })).toBeNull();
  fireEvent.click(button("Vue d’ensemble"));
  const grid = within(await ui.findByRole("dialog", { name: "Chemin de fer" }));
  expect(grid.getByText("Haut en bas · Webtoon")).toBeTruthy();
  expect(grid.queryByRole("combobox")).toBeNull();
  expect(grid.queryByRole("button", { name: "Double page" })).toBeNull();
});
