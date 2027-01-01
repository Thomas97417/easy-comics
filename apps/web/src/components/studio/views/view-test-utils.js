import { act, fireEvent, within } from "@testing-library/react/pure";

export function viewTabs(ui) {
  const bar = ui.getByRole("group", { name: "Vues du projet" });
  return [...bar.querySelectorAll("[data-view-tab]")].map(tab => tab.dataset.viewTab);
}

export async function openView(ui, name) {
  const bar = within(ui.getByRole("group", { name: "Vues du projet" }));
  fireEvent.mouseDown(bar.getByRole("button", { name: "Ouvrir un onglet" }), { button: 0 });
  const item = await ui.findByRole("menuitem", { name });
  await act(async () => fireEvent.click(item));
}

export function setStudioWidth(width = 1100) {
  Object.defineProperty(window.HTMLElement.prototype, "clientWidth", {
    configurable: true, get() { return this.firstElementChild?.hasAttribute("data-view") ? width : 0; },
  });
}
