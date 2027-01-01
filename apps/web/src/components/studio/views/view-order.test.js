import { expect, test } from "bun:test";
import { act, fireEvent, waitFor } from "@testing-library/react/pure";
import { mount, project, queryResult, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openView, setStudioWidth, viewTabs } from "./view-test-utils";

setupProjectTabs();

async function openTabs() {
  const app = await mount();
  await openView(app.ui, "Trame");
  await openView(app.ui, "Aperçu");
  return app;
}

// JSDOM ne mesure pas les onglets, dont les largeurs varient avec le titre et la vue active.
function measure(ui) {
  const strip = ui.getByRole("group", { name: "Vues du projet" });
  const tabs = [...strip.querySelectorAll("[data-sortable-view]")];
  const rects = [[0, 100], [104, 160], [268, 120]];
  tabs.forEach((tab, index) => {
    const [left, width] = rects[index];
    tab.getBoundingClientRect = () => new window.DOMRect(left, 0, width, 30);
  });
  return tabs;
}

const point = clientX => ({ clientX, clientY: 15, button: 0, buttons: 1 });

async function dragFirst(ui, button) {
  const tabs = measure(ui);
  fireEvent.mouseDown(button("Planches").querySelector("img"), point(30));
  fireEvent.mouseMove(document, point(40));
  await waitFor(() => expect(tabs[0].dataset.dragging).toBe("true"));
  fireEvent.mouseMove(document, point(310));
  await waitFor(() => expect(tabs[2].style.transform).toBe("translateX(-104px)"));
}

test("glisser un onglet inactif mémorise le nouvel ordre sans changer la sélection", async () => {
  const { ui, button } = await openTabs();
  const preview = button("Aperçu");
  await dragFirst(ui, button);
  fireEvent.mouseUp(document, point(310));
  fireEvent.click(button("Planches"));
  expect(viewTabs(ui)).toEqual(["script", "preview", "canvas"]);
  expect(button("Aperçu")).toBe(preview);
  expect(preview.getAttribute("aria-pressed")).toBe("true");
  ui.unmount();

  const reopened = await mount();
  await reopened.ui.findByRole("dialog", { name: "Aperçu de L’orage" });
  expect(viewTabs(reopened.ui)).toEqual(["script", "preview", "canvas"]);
});

test("Échap annule le déplacement et la croix ne déclenche pas de glissement", async () => {
  const { ui, button } = await openTabs();
  await dragFirst(ui, button);
  fireEvent.keyDown(document, { key: "Escape", code: "Escape" });
  expect(ui.container.querySelector("[data-dragging]")).toBeNull();
  expect(viewTabs(ui)).toEqual(["canvas", "script", "preview"]);
  fireEvent.mouseDown(button("Fermer l’onglet Planches"), point(90));
  fireEvent.mouseMove(document, point(130));
  expect(ui.container.querySelector("[data-dragging]")).toBeNull();
  fireEvent.mouseUp(document, point(130));
  expect(button("Aperçu").getAttribute("aria-pressed")).toBe("true");
});

test("un dépôt dans l’espace entre les onglets garde la cible survolée", async () => {
  const { ui, button } = await openTabs();
  await dragFirst(ui, button);
  fireEvent.mouseMove(document, point(266));
  fireEvent.mouseUp(document, point(266));
  expect(viewTabs(ui)).toEqual(["script", "preview", "canvas"]);
});

test("un appui long déplace l’onglet actif sur écran tactile", async () => {
  const { ui, button } = await openTabs();
  const tabs = measure(ui);
  const preview = button("Aperçu");
  fireEvent.touchStart(preview, { touches: [point(310)] });
  await waitFor(() => expect(tabs[2].dataset.dragging).toBe("true"));
  fireEvent.touchMove(preview, { touches: [point(30)] });
  fireEvent.touchEnd(preview);
  expect(viewTabs(ui)).toEqual(["preview", "canvas", "script"]);
  expect(preview.getAttribute("aria-pressed")).toBe("true");
});

test("Maj et les flèches réordonnent le volet droit sans déplacer la vue épinglée", async () => {
  setStudioWidth();
  const { ui, button } = await openTabs();
  fireEvent.click(button("Scinder la vue"));
  expect(viewTabs(ui)).toEqual(["chat", "canvas", "script", "preview"]);
  expect(button("Agent IA").closest("[data-sortable-view]")).toBeNull();
  const preview = button("Aperçu");
  act(() => preview.focus());
  fireEvent.keyDown(preview, { key: "ArrowLeft", shiftKey: true });
  expect(document.activeElement).toBe(preview);
  expect(viewTabs(ui)).toEqual(["chat", "canvas", "preview", "script"]);
  expect(preview.getAttribute("aria-pressed")).toBe("true");
  fireEvent.keyDown(button("Planches"), { key: "ArrowLeft", shiftKey: true });
  expect(viewTabs(ui)).toEqual(["chat", "canvas", "preview", "script"]);
  fireEvent.click(button("Quitter la vue partagée"));
  expect(viewTabs(ui)).toEqual(["canvas", "preview", "script", "chat"]);
});

test("les flèches suivent le nouvel ordre et le déplacement ne crée pas de visite", async () => {
  const { ui, button } = await openTabs();
  fireEvent.keyDown(button("Trame"), { key: "ArrowRight", shiftKey: true });
  expect(viewTabs(ui)).toEqual(["canvas", "preview", "script"]);
  fireEvent.click(button("Vue précédente"));
  expect(button("Trame").getAttribute("aria-pressed")).toBe("true");
  fireEvent.keyDown(button("Trame"), { key: "ArrowLeft" });
  expect(button("Aperçu").getAttribute("aria-pressed")).toBe("true");
  expect(viewTabs(ui)).toEqual(["canvas", "preview", "script"]);
});

test("le titre de la conversation se déplace avec son chevron sans ouvrir le sélecteur", async () => {
  setStudioWidth();
  const queries = { "agent/studio:conversations": queryResult([{ title: "L’orage en mer" }]) };
  const { ui, button } = await mount(project, "/atelier", "L’orage", { queries });
  await openView(ui, "Agent IA");
  const picker = button(/Changer de conversation.*L’orage en mer/);
  const tabs = measure(ui);
  fireEvent.mouseDown(picker, point(160));
  fireEvent.mouseMove(document, point(150));
  await waitFor(() => expect(tabs[1].dataset.dragging).toBe("true"));
  fireEvent.mouseMove(document, point(30));
  fireEvent.mouseUp(document, point(30));
  fireEvent.click(picker);
  expect(viewTabs(ui)).toEqual(["chat", "canvas"]);
  expect(tabs[1].contains(button("Afficher l’agent avec Planches"))).toBe(true);
  expect(ui.queryByRole("dialog", { name: /Conversations récentes/ })).toBeNull();
});
