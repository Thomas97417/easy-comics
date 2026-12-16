import { expect, spyOn, test } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import { currentDraftKey, draftStorageKey, listLocalDrafts, readDraft, writeDraft } from "@/lib/comic/storage";
import { mount, project, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

test("ouvrir une création du compte depuis la barre d’onglets télécharge le projet une seule fois", async () => {
  const cloud = await import("@/lib/comic/cloud");
  const download = spyOn(cloud, "loadComicDraft").mockResolvedValue({ title: project.title, pages: [newPage("Départ")] });
  const { ui, button, selected, choose } = await mount(project);
  fireEvent.mouseDown(button("Projet · L’orage"), { button: 0 });
  await ui.findByRole("menuitem", { name: "Renommer le projet" });
  expect(ui.queryByRole("menuitem", { name: /Nouveau projet|Ouvrir un projet/ })).toBeNull();
  fireEvent.keyDown(ui.getByRole("menu"), { key: "Escape" });
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
  fireEvent.click(button("Ouvrir un projet"));
  const picker = within(await ui.findByRole("dialog"));
  await picker.findByRole("button", { name: /L’orage/ });
  const input = picker.getByRole("searchbox");
  input.focus();
  fireEvent.input(input, { target: { value: "RIVAGE" } });
  fireEvent.keyUp(input, { key: "E" });
  expect(picker.queryByRole("button", { name: /L’orage/ })).toBeNull();
  fireEvent.click(await picker.findByRole("button", { name: /Le rivage/ }));
  await selected("Le rivage");
  fireEvent.click(ui.getByRole("tab", { name: "L’orage" }));
  await selected("L’orage");
  await choose(/Le rivage.*Ouvert/);
  await selected("Le rivage");
  expect(ui.getAllByRole("tab")).toHaveLength(2);
  expect(download).toHaveBeenCalledTimes(1);
});

test("l’atelier retrouve les modifications locales et garde des sélections et historiques indépendants", async () => {
  await writeDraft(draftStorageKey(project.draftKey), {
    draftKey: project.draftKey,
    comic: { title: "Le rivage modifié", pages: [newPage("Départ")] },
    cloud: { projectId: project._id, ownerId: project.ownerId, revision: 1, clean: false },
  });
  const { ui, router, selected, button, choose } = await mount(project);
  expect((await listLocalDrafts()).map(({ title }) => title)).toEqual(["L’orage"]);
  fireEvent.click(button(/Interlude.*calque/));
  fireEvent.click(button("Ajouter un texte"));
  await choose(/Le rivage/);
  await selected("Le rivage modifié");
  expect(router.state.location.search.projet).toBe(project._id);
  expect(button("Annuler").disabled).toBe(true);
  fireEvent.click(ui.getByRole("tab", { name: "L’orage" }));
  await selected("L’orage");
  expect(ui.getByRole("img", { name: "Planche Interlude" })).toBeTruthy();
  expect(button("Annuler").disabled).toBe(false);
  await choose(/Le rivage modifié.*Ouvert/);
  await selected("Le rivage modifié");
  expect(ui.getAllByRole("tab")).toHaveLength(2);
  expect((await readDraft(currentDraftKey)).comic.pages[1].layers).toHaveLength(1);
});

test("sans compte, la fermeture et la navigation au clavier préservent les brouillons homonymes", async () => {
  const { ui, router, selected, button, choose } = await mount();
  fireEvent.click(button("Nouveau projet"));
  fireEvent.click(await ui.findByRole("button", { name: "Créer le projet" }));
  await selected("Sans titre");
  const draftId = router.state.location.search.brouillon;
  const key = draftStorageKey(draftId);
  fireEvent.click(button("Ajouter un texte"));
  await waitFor(() => expect(button("Fermer Sans titre").disabled).toBe(false));
  fireEvent.click(button("Fermer Sans titre"));
  await selected("L’orage");
  expect((await readDraft(key)).comic.pages[0].layers).toHaveLength(1);
  await choose(/Sans titre/);
  await selected("Sans titre");
  expect(ui.getAllByRole("tab")).toHaveLength(2);
  fireEvent.click(button("Nouveau projet"));
  fireEvent.click(await ui.findByRole("button", { name: "Créer le projet" }));
  const second = await selected("Sans titre (2)");
  await waitFor(() => expect(button("Fermer Sans titre (2)").disabled).toBe(false));
  second.focus();
  fireEvent.keyDown(second, { key: "ArrowLeft" });
  const first = await selected("Sans titre");
  expect(router.state.location.search.brouillon).toBe(draftId);
  fireEvent.keyDown(first, { key: "Delete" });
  await waitFor(() => expect(ui.getAllByRole("tab")).toHaveLength(2));
  expect((await readDraft(key)).comic.pages[0].layers).toHaveLength(1);
  expect(document.activeElement).toBe(await selected("Sans titre"));
});
