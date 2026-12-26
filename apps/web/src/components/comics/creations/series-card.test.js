import { expect, mock, spyOn, test } from "bun:test";
import { getFunctionName } from "convex/server";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterContextProvider } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { ConvexProviderWithAuth } from "convex/react";
import { createElement } from "react";
import {
  chapters, delayedPage, mockClient, project, series, setupProjectDom,
} from "@/components/studio/projects/project-tabs-test-utils";

setupProjectDom();
const moon = { _id: "lune", title: "Lune", chapterCount: 0, publishedChapterCount: 0, webtoon: true };

async function mount(items, collections, queries = {}) {
  const { ProjectList } = await import("./project-list");
  const root = createRootRoute();
  const paths = ["/mes-creations", "/series/$seriesId", "/atelier", "/publications/$publicationId"];
  const router = createRouter({
    routeTree: root.addChildren(paths.map((path) => createRoute({ path, getParentRoute: () => root }))),
    history: createMemoryHistory({ initialEntries: ["/mes-creations"] }),
  });
  await router.load();
  const auth = { isAuthenticated: true, isLoading: false, fetchAccessToken: async () => "test" };
  const page = delayedPage();
  page.resolve(collections);
  const mutation = mock(async () => project);
  const client = mockClient(project, { mutation, chapters: items.map(p => ({ updatedAt: 1, ...p })), queries: { "comicSeries:listMine": page, ...queries } });
  // La liste ne doit télécharger aucune archive hors de la zone visible.
  const cache = new QueryClient();
  for (const p of items) cache.setQueryData(["project-thumbnail", p.ownerId, p._id, p.revision], null);
  const ui = render(createElement(RouterContextProvider, { router },
    createElement(ConvexProviderWithAuth, { client, useAuth: () => auth },
      createElement(QueryClientProvider, { client: cache }, createElement(ProjectList)))));
  const button = name => ui.getByRole("button", { name });
  return { router, ui, button, mutation };
}

test("la liste attend toutes les séries et conserve le regroupement et les numéros dans la grille", async () => {
  const first = delayedPage(), last = delayedPage();
  first.resolve([moon], "next");
  const draft = { ...project, targetSeries: series._id, updatedAt: 4 };
  const one = { ...chapters[0], updatedAt: 3, publishedRevision: 1, publicationIsPrivate: true };
  const two = { ...chapters[1], updatedAt: 2, publishedRevision: 1, revision: 2 };
  const { ui, button } = await mount([draft, one, two, { ...project, _id: "other", title: "Essai" }], [], {
    "comicSeries:listMine": first, "comicSeries:listMine:next": last,
  });
  expect(ui.queryByText("Sans série")).toBeNull();
  act(() => last.resolve([series]));
  const group = within(await ui.findByRole("region", { name: series.title }));
  expect(button("Afficher en liste").getAttribute("aria-pressed")).toBe("true");
  expect(button(/^Lune/).getAttribute("aria-expanded")).toBe("false");
  expect(group.getAllByRole("heading", { level: 3 }).map(h => h.textContent)).toEqual([draft.title, two.title, one.title]);
  expect(group.getByText("Modifications non publiées")).toBeTruthy();
  expect(group.getByText("Hors ligne")).toBeTruthy();
  expect(group.getByRole("link", { name: /Ouvrir Chapitre 2/ }).getAttribute("href")).toBe("/atelier?projet=project-1");
  expect(group.queryByText("Publier")).toBeNull();
  expect(within(ui.getByRole("region", { name: "Sans série" })).getByText("Essai")).toBeTruthy();
  fireEvent.click(button("Afficher en grille"));
  expect(group.getByText("Chapitre 1")).toBeTruthy();
  expect(group.getByText("Chapitre 2")).toBeTruthy();
  expect(group.queryByText("Chapitre 3")).toBeNull();
  fireEvent.click(button(/^Le Dernier Dragon/));
  expect(group.queryByRole("link")).toBeNull();
});

test("les anciens chapitres restent accessibles quand la série dépasse une page", async () => {
  const older = delayedPage(), recent = delayedPage();
  const items = Array.from({ length: 13 }, (_, index) => ({
    ...chapters[0], _id: "p" + index, chapter: 13 - index, title: "Titre " + (13 - index), updatedAt: 13 - index,
  }));
  recent.resolve(items.slice(0, 12), "next");
  const { ui, button } = await mount(items, [series], {
    "comicProjects:studioList": recent, "comicProjects:studioList:next": older,
  });
  expect(ui.queryByText("Chapitre 13")).toBeNull();
  act(() => older.resolve(items.slice(12)));
  await ui.findByText("BD · 13 chapitres en ligne");
  expect(ui.queryByText("Chapitre 1")).toBeNull();
  fireEvent.click(button(/Afficher la suite/));
  expect(ui.getByText("Chapitre 1")).toBeTruthy();
  expect(within(ui.getByRole("region", { name: series.title })).getAllByRole("link")).toHaveLength(13);
  expect(ui.getByRole("link", { name: "Tableau de bord" }).getAttribute("href")).toBe("/mes-creations?statistiques=30");
});

test("une série vide ouvre son premier brouillon au bon format sans annoncer de numéro", async () => {
  const { ui, router, button } = await mount([{ ...project, updatedAt: 1 }], [moon]);
  await ui.findByText("Aucun chapitre pour le moment.");
  const newChapter = button("Nouveau chapitre pour « Lune »");
  await act(async () => { fireEvent.click(newChapter); });
  expect(router.state.location.pathname).toBe("/atelier");
  expect(router.state.location.search).toMatchObject({ serie: "lune", webtoon: true, brouillon: expect.any(String) });
});

test("le menu de série sépare la modification de la fiche du lien public", async () => {
  const { ui, button } = await mount([project], [series]);
  await ui.findByText(series.title);
  fireEvent.mouseDown(button(/Options de « Le Dernier Dragon/), { button: 0 });
  const link = await ui.findByRole("menuitem", { name: "Voir la série en ligne" });
  expect(link.getAttribute("href")).toBe("/series/dragon");
  fireEvent.click(ui.getByRole("menuitem", { name: "Modifier la série" }));
  const dialog = within(await ui.findByRole("dialog", { name: /Modifier la série/i }));
  expect(dialog.getByLabelText("Titre de la série").value).toBe(series.title);
  fireEvent.click(dialog.getByRole("button", { name: "Choisir les tags" }));
  const tags = within(await ui.findByRole("dialog", { name: "Tags de la série" }));
  fireEvent.click(tags.getByRole("button", { name: "Aventure" }));
  fireEvent.click(tags.getByRole("button", { name: "Valider les tags" }));
  expect(await dialog.findByRole("button", { name: "Retirer le tag Aventure" })).toBeTruthy();
  expect(dialog.getByLabelText("Titre de la série").value).toBe(series.title);
});

test.each([
  ["Publier", "liste", project],
  ["Publier", "grille", { ...project, targetSeries: series._id }],
  ["Publier les modifications", "liste", { ...chapters[0], publishedRevision: 1, revision: 2 }],
  ["Remettre en ligne", "grille", { ...chapters[1], publishedRevision: 1, publicationIsPrivate: true }],
])("« %s » ouvre la publication du projet choisi en vue %s", async (label, layout, item) => {
  const { ui, router, button, mutation } = await mount([item, { ...project, _id: "other", title: "Essai" }], [series]);
  const cloud = await import("@/lib/comic/cloud");
  const publish = spyOn(cloud, "publishSavedComic");
  await ui.findByText(item.title);
  if (layout === "grille") fireEvent.click(button("Afficher en grille"));
  const title = item.chapter ? `Chapitre ${item.chapter} · ${item.title}` : item.title;
  fireEvent.mouseDown(button(`Options de « ${title} »`), { button: 0 });
  const action = await ui.findByRole("menuitem", { name: label });
  expect(action.getAttribute("href")).toBe("/mes-creations?publier=" + item._id);
  await act(async () => fireEvent.click(action));
  expect(router.state.location.pathname).toBe("/mes-creations");
  expect(router.state.location.search).toEqual({ publier: item._id });
  expect(publish).not.toHaveBeenCalled();
  expect(mutation).not.toHaveBeenCalled();
});

test("un chapitre déjà à jour propose de le lire sans le republier", async () => {
  const { ui, button } = await mount([{ ...chapters[0], publishedRevision: 1 }], [series]);
  await ui.findByText(chapters[0].title);
  fireEvent.mouseDown(button(/Options de « Chapitre 1/), { button: 0 });
  expect(await ui.findByRole("menuitem", { name: "Voir en ligne" })).toBeTruthy();
  expect(ui.queryByRole("menuitem", { name: /Publi|Remettre en ligne/ })).toBeNull();
});

test("les projets programmés ouvrent la programmation sans leur attribuer un numéro", async () => {
  const planned = { ...project, scheduledAt: Date.now() + 3600000, scheduledRevision: 1, seriesId: series._id };
  const { ui, button } = await mount([planned], [series]);
  await ui.findByText("Programmé");
  expect(ui.queryByText(/^Chapitre \d/)).toBeNull();
  fireEvent.mouseDown(button(/Options de « Le rivage/), { button: 0 });
  const action = await ui.findByRole("menuitem", { name: "Gérer la programmation" });
  expect(action.getAttribute("href")).toBe("/mes-creations?publier=cloud-id");
  expect(ui.queryByRole("menuitem", { name: /Publier/ })).toBeNull();
  expect(ui.queryByRole("menuitem", { name: "Voir en ligne" })).toBeNull();
});

test("créer un projet sans série permet de choisir le format avant de rejoindre l’atelier", async () => {
  const { ui, button } = await mount([project], [moon]);
  await ui.findByText(project.title);
  fireEvent.mouseDown(button("Créer"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Projet sans série" }));
  const dialog = within(await ui.findByRole("dialog"));
  expect(dialog.getByText("Webtoon")).toBeTruthy();
  expect(dialog.getByRole("button", { name: "Créer le projet" })).toBeTruthy();
});

test("renommer un brouillon transmet uniquement le titre et la révision affichée", async () => {
  const { ui, button, mutation } = await mount([project], []);
  const cloud = await import("@/lib/comic/cloud");
  const load = spyOn(cloud, "loadComicDraft");
  const save = spyOn(cloud, "saveComicDraft");
  await ui.findByText(project.title);
  fireEvent.mouseDown(button(/Options de « Le rivage/), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Renommer le brouillon" }));
  const dialog = within(await ui.findByRole("dialog"));
  const input = dialog.getByLabelText("Titre du brouillon");
  input.focus();
  fireEvent.input(input, { target: { value: "Nouveau titre" } });
  fireEvent.keyUp(input, { key: "e" });
  await act(async () => fireEvent.click(dialog.getByRole("button", { name: "Enregistrer" })));
  await waitFor(() => expect(mutation).toHaveBeenCalledTimes(1));
  expect(getFunctionName(mutation.mock.calls[0][0])).toBe("comicProjects:rename");
  expect(mutation.mock.calls[0][1]).toEqual({ projectId: project._id, revision: project.revision, title: "Nouveau titre" });
  expect(load).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});

test("les dossiers séparent projets, archives et corbeille et demandent confirmation avant restauration", async () => {
  const items = [
    project, { ...project, _id: "archived", title: "Le phare", folder: "archive" },
    { ...project, _id: "trashed", title: "Les flots", folder: "trash" },
  ];
  const { ui, button, mutation } = await mount(items, []);
  await ui.findByText(project.title);
  expect(ui.queryByText("Les flots")).toBeNull();
  fireEvent.click(button(/^Archives/));
  expect(ui.getByText("Le phare")).toBeTruthy();
  expect(ui.queryByText(project.title)).toBeNull();
  fireEvent.click(button(/^Corbeille 1/));
  expect(ui.getByText("Les flots")).toBeTruthy();
  expect(button("Supprimer définitivement")).toBeTruthy();
  fireEvent.click(button("Restaurer"));
  const dialog = within(await ui.findByRole("dialog"));
  expect(mutation).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(dialog.getByRole("button", { name: "Restaurer le projet" })));
  expect(getFunctionName(mutation.mock.calls[0][0])).toBe("comicProjects:organizeProject");
  expect(mutation.mock.calls[0][1]).toMatchObject({ projectId: "trashed", revision: project.revision, operation: "restore" });
});

test("le résumé peut être corrigé et la couverture automatique restaurée dans le même formulaire", async () => {
  const { ui, button, mutation } = await mount([project], [{ ...series, description: "Ancien résumé", customCover: true }]);
  await ui.findByText(series.title);
  fireEvent.mouseDown(button(`Options de « ${series.title} »`), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Modifier la série" }));
  const dialog = within(await ui.findByRole("dialog"));
  const field = dialog.getByDisplayValue("Ancien résumé");
  field.focus();
  fireEvent.input(field, { target: { value: "Nouveau résumé" } });
  fireEvent.keyUp(field, { key: "é" });
  fireEvent.click(dialog.getByRole("button", { name: "Revenir au chapitre" }));
  await act(async () => fireEvent.click(dialog.getByRole("button", { name: "Enregistrer" })));
  expect(getFunctionName(mutation.mock.calls[0][0])).toBe("comicSeries:setTags");
  expect(mutation.mock.calls[0][1]).toMatchObject({ seriesId: series._id, description: "Nouveau résumé", resetCover: true });
});

test("dupliquer un projet copie ses planches dans un nouveau brouillon privé", async () => {
  const { ui, button, mutation } = await mount([project], []);
  const cloud = await import("@/lib/comic/cloud");
  const pages = [{ layers: [{ id: "x" }] }];
  spyOn(cloud, "loadComicDraft").mockResolvedValue({ pages, title: project.title });
  const save = spyOn(cloud, "saveComicDraft").mockResolvedValue({});
  await ui.findByText(project.title);
  fireEvent.mouseDown(button(/Options de « Le rivage/), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Dupliquer" }));
  const dialog = within(await ui.findByRole("dialog"));
  await act(async () => fireEvent.click(dialog.getByRole("button", { name: "Dupliquer le projet" })));
  const [comic, key, revision] = save.mock.calls[0];
  expect(comic).toMatchObject({ pages, title: project.title + " · Copie" });
  expect(key).not.toBe(project.draftKey);
  expect(revision).toBe(0);
  expect(mutation).not.toHaveBeenCalled();
});
