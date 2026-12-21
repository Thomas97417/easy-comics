import { expect, mock, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { chapters, mockSeries, mount, project, series, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

const chapter = { ...chapters[0], publishedRevision: 1 };
const sameTitle = { ...series, title: chapter.title };
const url = "/atelier?projet=" + chapter._id;

async function renameDialog(ui, trigger, action) {
  fireEvent.mouseDown(await ui.findByRole("button", { name: trigger }), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: action }));
  return within(await ui.findByRole("dialog", { name: action }));
}

function enter(input, value) {
  input.focus();
  fireEvent.input(input, { target: { value } });
  fireEvent.keyUp(input, { key: "e" });
}

test("un chapitre publié change de titre dans le brouillon, même si sa série porte le même nom", async () => {
  await mockSeries();
  const mutation = mock(async () => ({ ...chapter, title: "Le retour", revision: 2 }));
  const { ui, button, selected } = await mount(chapter, url, chapter.title, { series: sameTitle, mutation });
  const dialog = await renameDialog(ui, /Chapitre 1 ·/, "Renommer le chapitre");
  const input = dialog.getByLabelText("Nom du chapitre");
  expect(input.value).toBe(chapter.title);
  expect(dialog.getByText(/après publication/)).toBeTruthy();
  enter(input, "  Le retour  ");
  fireEvent.click(dialog.getByRole("button", { name: "Enregistrer" }));
  await selected("Le retour");
  expect(button("Chapitre 1 · Le retour")).toBeTruthy();
  expect(button("Série · " + sameTitle.title)).toBeTruthy();
  expect(button("Publier les modifications")).toBeTruthy();
  expect(mutation).not.toHaveBeenCalled();
  fireEvent.mouseDown(button(/Chapitre 1 ·/), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Enregistrer maintenant" }));
  await waitFor(() => expect(mutation).toHaveBeenCalledTimes(1));
  expect(getFunctionName(mutation.mock.calls[0][0])).toBe("comicProjects:rename");
  expect(mutation.mock.calls[0][1]).toEqual({ projectId: chapter._id, revision: 1, title: "Le retour" });
});

test("renommer la série envoie uniquement son titre et garde le chapitre en ligne intact", async () => {
  await mockSeries();
  const pending = Promise.withResolvers();
  const mutation = mock(() => pending.promise);
  const { ui, button } = await mount(chapter, url, chapter.title, { series: sameTitle, mutation });
  const dialog = await renameDialog(ui, "Série · " + sameTitle.title, "Renommer la série");
  const input = dialog.getByLabelText("Nom de la série");
  expect(input.value).toBe(sameTitle.title);
  expect(dialog.getByText(/immédiatement/)).toBeTruthy();
  const save = dialog.getByRole("button", { name: "Enregistrer" });
  expect(save.disabled).toBe(true);
  enter(input, "  ");
  expect(save.disabled).toBe(true);
  enter(input, "  Nouvelle série  ");
  fireEvent.click(save);
  expect(input.disabled).toBe(true);
  expect(mutation).toHaveBeenCalledTimes(1);
  const [reference, args] = mutation.mock.calls[0];
  expect(getFunctionName(reference)).toBe("comicSeries:rename");
  expect(args).toEqual({ seriesId: series._id, title: "Nouvelle série" });
  await act(async () => pending.resolve(null));
  await waitFor(() => expect(ui.queryByRole("dialog")).toBeNull());
  expect(button("Chapitre 1 · " + chapter.title)).toBeTruthy();
  expect(ui.getByRole("link", { name: "Voir en ligne" })).toBeTruthy();
});

test("un brouillon lié à une série encore privée propose les deux renommages et conserve la saisie après une erreur", async () => {
  const mutation = mock(async () => { throw new Error("offline"); });
  const draft = "/atelier?brouillon=" + crypto.randomUUID() + "&serie=" + series._id;
  const { ui } = await mount(project, draft, "Sans titre", {
    series: { ...series, chapterCount: 0, publishedChapterCount: 0 }, mutation,
  });
  const chapterDialog = await renameDialog(ui, /Chapitre 1 · Sans titre/, "Renommer le chapitre");
  expect(chapterDialog.getByLabelText("Nom du chapitre").value).toBe("Sans titre");
  fireEvent.click(chapterDialog.getByRole("button", { name: "Annuler" }));
  const dialog = await renameDialog(ui, "Série · " + series.title, "Renommer la série");
  const input = dialog.getByLabelText("Nom de la série");
  enter(input, "Les cendres");
  fireEvent.click(dialog.getByRole("button", { name: "Enregistrer" }));
  expect((await dialog.findByRole("alert")).textContent).toContain("Impossible de renommer");
  expect(input.value).toBe("Les cendres");
  expect(input.disabled).toBe(false);
});

test("un projet sans série conserve le formulaire de renommage du projet", async () => {
  const { ui, selected } = await mount(project);
  const dialog = await renameDialog(ui, "Projet · L’orage", "Renommer le projet");
  const input = dialog.getByLabelText("Nom du projet");
  expect(input.value).toBe("L’orage");
  enter(input, "La pluie");
  fireEvent.click(dialog.getByRole("button", { name: "Enregistrer" }));
  await selected("La pluie");
});
