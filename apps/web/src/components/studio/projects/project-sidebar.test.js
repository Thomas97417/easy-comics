import { expect, test } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react/pure";
import { mount, project, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

test("Projets et Récents se replient indépendamment sans perdre la sélection ni les conversations dépliées", async () => {
  const { ui, button, selected } = await mount(project);
  const sidebar = within(ui.getByRole("complementary", { name: "Navigation de l’atelier" }));
  const projects = button("Projets");
  const recent = await sidebar.findByRole("button", { name: "Récents" });
  const threads = "Conversations · Le rivage";
  fireEvent.click(button(threads));
  fireEvent.click(recent);
  expect(recent.getAttribute("aria-expanded")).toBe("false");
  await waitFor(() => expect(sidebar.queryByRole("button", { name: threads })).toBeNull());
  expect(projects.getAttribute("aria-expanded")).toBe("true");
  await selected("L’orage");

  fireEvent.click(projects);
  await waitFor(() => expect(sidebar.queryByRole("tablist")).toBeNull());
  expect(ui.getByRole("img", { name: "Planche Ouverture" })).toBeTruthy();
  fireEvent.click(recent);
  expect((await sidebar.findByRole("button", { name: threads })).getAttribute("aria-expanded")).toBe("true");
  expect(projects.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(projects);
  await selected("L’orage");
});

test("les raccourcis de Projets ouvrent le sélecteur et la création même quand la liste est repliée", async () => {
  const { ui, button, selected } = await mount();
  fireEvent.click(button("Projets"));
  fireEvent.click(button("Voir tous les projets"));
  const picker = await ui.findByRole("dialog", { name: "Ouvrir un projet" });
  expect(within(picker).getByRole("searchbox")).toBeTruthy();
  fireEvent.click(within(picker).getByRole("button", { name: "Fermer" }));
  await waitFor(() => expect(ui.queryByRole("dialog")).toBeNull());
  expect(button("Projets").getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(button("Créer un nouveau projet"));
  const workspace = await ui.findByRole("main", { name: "Nouveau projet" });
  fireEvent.click(within(workspace).getByRole("button", { name: "Page blanche" }));
  await ui.findByRole("img", { name: "Planche Page 1" });
  fireEvent.click(button("Projets"));
  await selected("Sans titre");
});
