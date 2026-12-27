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

test("le fichier .comic téléchargé s’ouvre dans un autre onglet et garde le brouillon initial", async () => {
  const { ui, button, selected } = await mount();
  const { exportComic } = await import("@/lib/comic/export");
  const { newText } = await import("@/lib/comic/model");
  const page = newPage("Envol");
  page.layers = [{ ...newText(page, "text"), text: "Bonjour !" }];
  const title = "Nouvelle histoire";
  let download, archive;
  spyOn(window.HTMLAnchorElement.prototype, "click").mockImplementation(function () { download = this.download; });
  spyOn(URL, "createObjectURL").mockImplementation(blob => { archive = blob; return "blob:test"; });
  await exportComic({ title, pages: [page], readingDirection: "rtl", targetSeries: "old" }, page, "comic");
  expect(download).toBe(title + ".comic");
  fireEvent.click(button("Ouvrir un projet"));
  const picker = within(await ui.findByRole("dialog"));
  const input = picker.getByLabelText("Fichier de projet .comic");
  fireEvent.change(input, { target: { files: [new File([archive], download)] } });
  await selected(title);
  expect(ui.getByRole("tab", { name: "L’orage" })).toBeTruthy();
  const draft = (await storage.listLocalDrafts()).find(row => row.title === title);
  const imported = await storage.readDraft(storage.draftStorageKey(draft.draftId));
  expect(imported.comic.pages[0].layers[0].text).toBe("Bonjour !");
  expect(imported.comic.readingDirection).toBe("rtl");
  expect(imported.comic.targetSeries).toBeUndefined();
});

test("un brouillon ouvert reste protégé lorsque l’invité range ses projets locaux", async () => {
  const { ui, button } = await mount();
  fireEvent.click(button("Ouvrir un projet"));
  const picker = within(await ui.findByRole("dialog"));
  fireEvent.click(picker.getByRole("button", { name: "Brouillons" }));
  fireEvent.click(picker.getByRole("button", { name: "Gérer les brouillons de cet appareil" }));
  const manager = within(await ui.findByRole("dialog", { name: "Brouillons sur cet appareil" }));
  expect((await manager.findByRole("button", { name: "Archiver" })).disabled).toBe(true);
  fireEvent.click(manager.getByRole("button", { name: "Dupliquer" }));
  const copy = await manager.findByText("L’orage · Copie");
  const archive = within(copy.parentElement).getByRole("button", { name: "Archiver" });
  await waitFor(() => expect(archive.disabled).toBe(false));
  fireEvent.click(archive);
  await waitFor(() => expect(!!manager.queryByText("L’orage · Copie")).toBe(false));
  fireEvent.click(manager.getByRole("button", { name: "Archives" }));
  expect(await manager.findByText("L’orage · Copie")).toBeTruthy();
  fireEvent.click(manager.getByRole("button", { name: "Restaurer" }));
  await manager.findByText("Dossier vide.");
  fireEvent.click(manager.getByRole("button", { name: "Revenir aux projets" }));
  expect(await ui.findByRole("button", { name: /L’orage · Copie/ })).toBeTruthy();
});
