import { expect, spyOn, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import * as storage from "@/lib/comic/storage";
import { delayedPage, mount, project, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

test("Ouvrir attend les deux listes préchargées et réutilise les résultats à chaque ouverture", async () => {
  const local = Promise.withResolvers();
  const read = spyOn(storage, "listLocalDrafts").mockReturnValue(local.promise);
  const account = delayedPage();
  const { ui, button } = await mount(project, "/atelier", "L’orage", { queries: { "comicProjects:studioList": account } });
  expect(read).toHaveBeenCalled();
  expect(account.listeners.size).toBeGreaterThan(0);
  const reads = read.mock.calls.length;
  fireEvent.click(button("Ouvrir un projet"));
  await act(async () => account.resolve([project]));
  expect(ui.queryByRole("dialog")).toBeNull();
  await act(async () => local.resolve([{ draftId: "test", title: "L’esquisse", pageCount: 2 }]));
  const dialog = await ui.findByRole("dialog");
  expect(dialog.textContent).not.toContain("Chargement");
  const picker = within(dialog);
  expect(picker.getByRole("button", { name: /L’esquisse/ })).toBeTruthy();
  expect(picker.getByRole("button", { name: /Le rivage/ })).toBeTruthy();
  fireEvent.click(picker.getByRole("button", { name: "Brouillons" }));
  expect(picker.queryByRole("button", { name: /Le rivage/ })).toBeNull();
  fireEvent.click(picker.getByRole("button", { name: "Mes créations" }));
  expect(picker.queryByRole("button", { name: /L’esquisse/ })).toBeNull();
  fireEvent.click(picker.getByRole("button", { name: "Fermer" }));
  await waitFor(() => expect(ui.queryByRole("dialog")).toBeNull());
  fireEvent.click(button("Ouvrir un projet"));
  const reopened = within(await ui.findByRole("dialog"));
  expect(reopened.getByRole("button", { name: "Tous", pressed: true })).toBeTruthy();
  expect(reopened.getByRole("button", { name: /L’esquisse/ })).toBeTruthy();
  expect(read.mock.calls.length).toBe(reads);
});

test("Échap annule l’ouverture anticipée et un invité peut retrouver ses brouillons sans connexion", async () => {
  const pending = Promise.withResolvers();
  spyOn(storage, "listLocalDrafts").mockReturnValue(pending.promise);
  const { ui, button } = await mount();
  const trigger = button("Ouvrir un projet");
  fireEvent.click(trigger);
  expect(ui.queryByRole("dialog")).toBeNull();
  fireEvent.keyDown(trigger, { key: "Escape" });
  await act(async () => pending.resolve([{ draftId: "test", title: "L’esquisse", pageCount: 2 }]));
  expect(ui.queryByRole("dialog")).toBeNull();
  fireEvent.click(trigger);
  const picker = within(await ui.findByRole("dialog"));
  expect(picker.getByRole("button", { name: /L’esquisse/ })).toBeTruthy();
  expect(picker.getByRole("link", { name: "Se connecter" })).toBeTruthy();
});

test("une écriture pendant le préchargement l’emporte et la copie passée sur le compte disparaît", async () => {
  const pending = Promise.withResolvers();
  const read = spyOn(storage, "listLocalDrafts").mockReturnValue(pending.promise);
  const { ui, button } = await mount(project);
  const draftKey = crypto.randomUUID();
  const key = storage.draftStorageKey(draftKey);
  const draft = { draftKey, comic: { title: "Titre récent", pages: [newPage("Départ")] } };
  const reads = read.mock.calls.length;
  await storage.writeDraft(key, draft);
  await act(async () => pending.resolve([{ draftId: draftKey, title: "Titre obsolète", pageCount: 1 }]));
  fireEvent.click(button("Ouvrir un projet"));
  const picker = within(await ui.findByRole("dialog"));
  expect(picker.getByRole("button", { name: /Titre récent/ })).toBeTruthy();
  expect(picker.queryByText("Titre obsolète")).toBeNull();
  await act(async () => storage.writeDraft(key, {
    ...draft, cloud: { projectId: project._id, ownerId: project.ownerId, revision: 1, clean: true },
  }));
  expect(picker.queryByText("Titre récent")).toBeNull();
  expect(read.mock.calls.length).toBe(reads);
});

test("les créations du compte et les exemples restent accessibles quand les brouillons sont indisponibles", async () => {
  spyOn(storage, "listLocalDrafts").mockRejectedValue(new Error("Stockage indisponible"));
  const { ui, button } = await mount(project);
  fireEvent.click(button("Ouvrir un projet"));
  const picker = within(await ui.findByRole("dialog"));
  expect(picker.getByRole("alert").textContent).toContain("indisponibles");
  expect(picker.getByRole("button", { name: /Le rivage/ })).toBeTruthy();
  fireEvent.click(picker.getByRole("button", { name: "Ouvrir un exemple" }));
  expect(await ui.findByRole("heading", { name: "Ouvrir un exemple" })).toBeTruthy();
});
