import { expect, test } from "bun:test";
import { act, fireEvent, waitFor } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import { draftStorageKey, writeDraft } from "@/lib/comic/storage";
import { mount, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

async function openProjects() {
  const view = await mount();
  for (const title of ["Lune", "Au fil de l’eau"]) {
    const draftKey = crypto.randomUUID();
    await writeDraft(draftStorageKey(draftKey), { draftKey, comic: { title, pages: [newPage("Page 1")] } });
    await view.choose(new RegExp(title));
    await view.selected(title);
  }
  return view;
}

function order(ui) {
  return ui.getAllByRole("tab").map((tab) => tab.title);
}

const row = tab => tab.closest("[data-project-row]");

// JSDOM ne calcule pas la position des onglets. On simule trois hauteurs différentes.
function measureTabs(ui) {
  const tabs = ui.getAllByRole("tab");
  const rects = [[0, 130], [130, 100], [230, 160]];
  tabs.forEach((tab, index) => {
    const [top, height] = rects[index];
    row(tab).getBoundingClientRect = () => new window.DOMRect(0, top, 250, height);
  });
  return tabs;
}

async function dragFirstToLast(ui) {
  const tabs = measureTabs(ui);
  const point = (clientY) => ({ button: 0, buttons: 1, clientX: 50, clientY });
  fireEvent.mouseDown(tabs[0], point(50));
  fireEvent.mouseMove(document, point(60));
  await waitFor(() => expect(row(tabs[0]).dataset.dragging).toBe("true"));
  fireEvent.mouseMove(document, point(310));
  await waitFor(() => expect(row(tabs[2]).style.transform).toBe("translateY(-130px)"));
}

test("déposer un onglet inactif conserve le projet actif et mémorise le nouvel ordre", async () => {
  const { ui, router, selected } = await openProjects();
  const url = router.state.location.href;
  const active = await selected("Au fil de l’eau");
  await dragFirstToLast(ui);
  fireEvent.mouseUp(document, { clientX: 50, clientY: 310 });
  expect(order(ui)).toEqual(["Lune", "Au fil de l’eau", "L’orage"]);
  expect(await selected("Au fil de l’eau")).toBe(active);
  expect(router.state.location.href).toBe(url);
  ui.unmount();

  const back = await mount(undefined, "/atelier", "Au fil de l’eau");
  expect(order(back.ui)).toEqual(["Lune", "Au fil de l’eau", "L’orage"]);
  await waitFor(() => expect(back.router.state.location.href).toBe(url));
});

test("sur écran tactile, les onglets homonymes gardent leur numéro après déplacement", async () => {
  const { ui, button, selected, router } = await mount();
  for (const title of ["Sans titre", "Sans titre (2)"]) {
    fireEvent.click(button("Nouveau projet"));
    fireEvent.click(await ui.findByRole("button", { name: "Créer le projet" }));
    await selected(title);
    await waitFor(() => expect(button(`Fermer ${title}`).disabled).toBe(false));
  }
  const url = router.state.location.href;
  const second = measureTabs(ui)[2];
  fireEvent.touchStart(second, { touches: [{ clientX: 50, clientY: 310 }] });
  await waitFor(() => expect(row(second).dataset.dragging).toBe("true"));
  fireEvent.touchMove(second, { touches: [{ clientX: 50, clientY: 170 }] });
  fireEvent.touchEnd(second);
  expect(order(ui)).toEqual(["L’orage", "Sans titre (2)", "Sans titre"]);
  expect(await selected("Sans titre (2)")).toBe(second);
  ui.unmount();

  const back = await mount(undefined, "/atelier", "Sans titre (2)");
  expect(order(back.ui)).toEqual(["L’orage", "Sans titre (2)", "Sans titre"]);
  await waitFor(() => expect(back.router.state.location.href).toBe(url));
});

test("Échap annule un déplacement sans modifier la session", async () => {
  const { ui } = await openProjects();
  await dragFirstToLast(ui);
  fireEvent.keyDown(document, { key: "Escape", code: "Escape" });
  expect(ui.container.querySelector("[data-dragging]")).toBeNull();
  expect(order(ui)).toEqual(["L’orage", "Lune", "Au fil de l’eau"]);
  ui.unmount();
  const back = await mount(undefined, "/atelier", "Au fil de l’eau");
  expect(order(back.ui)).toEqual(["L’orage", "Lune", "Au fil de l’eau"]);
});

test("Maj et les flèches déplacent le projet actif, les flèches seules suivent le nouvel ordre", async () => {
  const { ui, selected } = await openProjects();
  const active = await selected("Au fil de l’eau");
  act(() => active.focus());
  await act(async () => fireEvent.keyDown(active, { key: "ArrowUp", shiftKey: true }));
  expect(order(ui)).toEqual(["L’orage", "Au fil de l’eau", "Lune"]);
  expect(document.activeElement).toBe(await selected("Au fil de l’eau"));
  fireEvent.keyDown(active, { key: "ArrowDown" });
  await selected("Lune");
  ui.unmount();
  const back = await mount(undefined, "/atelier", "Lune");
  expect(order(back.ui)).toEqual(["L’orage", "Au fil de l’eau", "Lune"]);
});
