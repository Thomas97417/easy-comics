import { expect, spyOn, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { delayedPage, project, series, setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";
import { moveDraft } from "@/lib/comic/draft-folders";
import { sampleComic } from "@/lib/comic/sample";
import * as storage from "@/lib/comic/storage";
import { mount, saveLocal } from "./creation-test-utils";

setupProjectDom();

test("un invité retrouve ses brouillons sans charger le compte et peut créer un autre projet", async () => {
  await saveLocal("Mon premier essai", { key: storage.currentDraftKey });
  const id = crypto.randomUUID();
  await saveLocal("La tour", { key: storage.draftStorageKey(id), webtoon: true });
  const { ui, watch, button, router } = await mount([], [], {}, { guest: true });
  const link = await ui.findByRole("link", { name: /Ouvrir La tour/ });
  expect(link.getAttribute("href")).toBe("/atelier?brouillon=" + id);
  expect(ui.getByRole("link", { name: /Ouvrir Mon premier essai/ }).getAttribute("href")).toBe("/atelier?local=true");
  expect(ui.getAllByText("Sur cet appareil")).toHaveLength(2);
  expect(ui.getByText(/Webtoon · 1 séquence/)).toBeTruthy();
  expect(ui.queryByRole("link", { name: "Tableau de bord" })).toBeNull();
  expect(ui.getByRole("link", { name: "Se connecter" }).getAttribute("href")).toContain("retour=");
  fireEvent.click(button("Créer"));
  await waitFor(() => expect(router.state.location.href).toBe("/atelier?nouveau=true"));
  expect(ui.queryByRole("dialog")).toBeNull();
  expect(watch).not.toHaveBeenCalled();
});

test("l’exemple par défaut est ignoré jusqu’à la première retouche, même sans changement de titre", async () => {
  const draft = { draftKey: crypto.randomUUID(), comic: sampleComic };
  await storage.writeDraft(storage.currentDraftKey, draft);
  const { ui } = await mount();
  await ui.findByText("Aucune création enregistrée");
  expect(ui.queryByRole("link", { name: /brouillon local/ })).toBeNull();
  expect(ui.queryByText(sampleComic.title)).toBeNull();
  await act(() => storage.writeDraft(storage.currentDraftKey, {
    ...draft, comic: { ...sampleComic, scenario: "Nouvelle fin" },
  }));
  expect(await ui.findByText(sampleComic.title)).toBeTruthy();
});

test("les projets locaux rejoignent leur série et les filtres par emplacement fonctionnent aussi en grille", async () => {
  const id = await saveLocal("Le phare", { targetSeries: series._id });
  await saveLocal("Copie déjà sur le compte", { draftKey: project.draftKey });
  await saveLocal("Autre compte", { cloud: { ownerId: "autre", projectId: "autre", clean: false, revision: 1 } });
  const { ui, button } = await mount([{ ...project, targetSeries: series._id }], [series]);
  const group = within(await ui.findByRole("region", { name: series.title }));
  expect(group.getByText("BD · 2 brouillons")).toBeTruthy();
  expect(group.getAllByRole("heading", { level: 3 }).map(h => h.textContent)).toEqual(["Le phare", project.title]);
  expect(group.getByText("Sur cet appareil")).toBeTruthy();
  expect(group.getByText("Sur mon compte")).toBeTruthy();
  expect(button("Projets 2")).toBeTruthy();
  expect(ui.queryByText("Autre compte")).toBeNull();
  expect(ui.queryByText("Copie déjà sur le compte")).toBeNull();
  fireEvent.click(button("Afficher en grille"));
  fireEvent.mouseDown(button("Filtrer les créations"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitemradio", { name: "Sur cet appareil" }));
  expect(ui.queryByText(project.title)).toBeNull();
  expect(ui.getByRole("link", { name: /Ouvrir Le phare/ }).getAttribute("href")).toBe("/atelier?brouillon=" + id);
  fireEvent.click(button(/Effacer les filtres/));
  expect(ui.getByText(project.title)).toBeTruthy();
});

test("un brouillon archivé sur cet appareil peut être restauré sans modifier le compte", async () => {
  const id = await saveLocal("Dunes");
  const [draft] = await storage.listLocalDrafts();
  await moveDraft(draft, undefined, "archive");
  const { ui, button, mutation } = await mount([project]);
  fireEvent.click(await ui.findByRole("button", { name: "Archives 1" }));
  expect(ui.getByText("Dunes")).toBeTruthy();
  expect(ui.queryByRole("link", { name: /Ouvrir Dunes/ })).toBeNull();
  fireEvent.click(button("Restaurer"));
  const dialog = within(await ui.findByRole("dialog"));
  await act(async () => fireEvent.click(dialog.getByRole("button", { name: "Restaurer le projet" })));
  await waitFor(() => expect(button("Projets 2")).toBeTruthy());
  fireEvent.click(button("Projets 2"));
  expect(ui.getByRole("link", { name: /Ouvrir Dunes/ }).getAttribute("href")).toBe("/atelier?brouillon=" + id);
  expect(mutation).not.toHaveBeenCalled();
});

test("un stockage de navigateur indisponible laisse les créations du compte accessibles", async () => {
  spyOn(storage, "listLocalDrafts").mockRejectedValue(new Error("Stockage bloqué"));
  const { ui } = await mount([project]);
  expect(await ui.findByRole("alert")).toBeTruthy();
  expect(await ui.findByText(project.title)).toBeTruthy();
});

test("une réponse lente du compte ne bloque pas la reprise locale et la synchronisation retire la copie", async () => {
  const account = delayedPage();
  const draftKey = await saveLocal("La traversée");
  const { ui, button } = await mount([], [], { "comicProjects:studioList": account });
  const local = await ui.findByRole("link", { name: /Ouvrir La traversée/ });
  expect(local.getAttribute("href")).toBe("/atelier?brouillon=" + draftKey);
  expect(ui.getByRole("status").textContent).toContain("Chargement");
  act(() => account.resolve([{ ...project, title: "La traversée", draftKey, updatedAt: Date.now() }]));
  expect(button("Projets 1")).toBeTruthy();
  expect(ui.getByRole("link", { name: /Ouvrir La traversée/ }).getAttribute("href")).toBe("/atelier?projet=" + project._id);
  expect(ui.queryByText("Sur cet appareil")).toBeNull();
});
