import { expect, mock, spyOn, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import { newSequence } from "@/lib/comic/webtoon";
import { currentDraftKey, listLocalDrafts, readDraft, writeDraft } from "@/lib/comic/storage";
import { chapters, delayedPage, mount, project, series, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

const saved = {
  ...project, revision: 3, publishedRevision: 1, publicationVersion: 1, publicationId: "chapter",
  live: { title: "L’ancienne île", pageCount: 1, description: "Le début" },
};
const url = "/atelier?projet=" + project._id;

async function mockDraft() {
  const cloud = await import("@/lib/comic/cloud");
  spyOn(cloud, "loadComicDraft").mockResolvedValue({ title: project.title, pages: [newPage("Départ")] });
  return cloud;
}

function enterTitle(input, value) {
  input.focus();
  fireEvent.input(input, { target: { value } });
  fireEvent.keyUp(input, { key: "e" });
}

test("la première publication sépare les titres et affiche les étapes sans déplacer le bouton", async () => {
  const cloud = await mockDraft();
  const pending = Promise.withResolvers();
  const publish = spyOn(cloud, "publishSavedComic").mockReturnValue(pending.promise);
  const { ui, button } = await mount(project, url, project.title);
  fireEvent.click(button("Publier"));
  const dialog = within(await ui.findByRole("dialog", { name: "Publier un chapitre" }));
  const chapter = dialog.getByLabelText("Titre du chapitre");
  const seriesTitle = dialog.getByLabelText("Titre de la série");
  const submit = dialog.getByRole("button", { name: "Publier le chapitre" });
  expect(chapter.value).toBe(project.title);
  enterTitle(seriesTitle, "Les marées");
  expect(chapter.value).toBe(project.title);
  enterTitle(chapter, "   ");
  expect(submit.disabled).toBe(true);
  enterTitle(chapter, "  La fugue  ");
  expect(seriesTitle.value).toBe("Les marées");
  await act(async () => fireEvent.click(submit));
  expect(publish.mock.calls[0][0].title).toBe(project.title);
  expect(publish.mock.calls[0][1]).toMatchObject({ chapterTitle: "La fugue", seriesTitle: "Les marées" });
  expect(submit.disabled).toBe(true);
  expect(submit.getAttribute("aria-busy")).toBe("true");
  expect(submit.textContent).toBe("Publier le chapitre");
  expect(submit.querySelector('svg[class*="animate-spin"]')).toBeTruthy();
  expect(dialog.getByRole("button", { name: "Réduire" }).disabled).toBe(false);
  expect(dialog.getByRole("progressbar", { name: "Préparation des planches" }).value).toBe(0);
  expect(dialog.getByRole("status").textContent).toContain("0/1");
  const report = publish.mock.calls[0][2];
  act(() => report({ phase: "uploading", completed: 1, total: 2 }));
  expect(dialog.getByRole("progressbar", { name: "Envoi des fichiers" }).value).toBe(1);
  expect(dialog.getByRole("status").textContent).toContain("1/2");
  act(() => report({ phase: "finalizing" }));
  expect(dialog.getByRole("status").textContent).toBe("Finalisation de la publication…");
  await act(async () => pending.reject(new Error("Échec du transfert")));
  expect(dialog.getByRole("alert")).toBeTruthy();
  expect(submit.disabled).toBe(false);
  expect(submit.querySelector('svg[class*="animate-spin"]')).toBeNull();
  expect(chapter.value).toBe("  La fugue  ");
});

test("réduire conserve l’envoi, ses champs et la page courante, même après une reprise", async () => {
  const cloud = await mockDraft();
  const pending = Promise.withResolvers();
  const publish = spyOn(cloud, "publishSavedComic").mockReturnValueOnce(pending.promise).mockResolvedValue({ publicationId: "chapter" });
  const { ui, button, router } = await mount(project, url, project.title);
  fireEvent.click(button("Publier"));
  const dialog = within(await ui.findByRole("dialog"));
  enterTitle(dialog.getByLabelText("Titre du chapitre"), "La fugue");
  fireEvent.click(dialog.getByRole("button", { name: "Publier le chapitre" }));
  fireEvent.click(dialog.getByRole("button", { name: "Réduire" }));
  await waitFor(() => expect(ui.queryByRole("dialog")).toBeNull());
  const dock = within(await ui.findByRole("complementary", { name: "Suivi des publications" }));
  expect(dock.getByText("La fugue")).toBeTruthy();
  expect(publish.mock.calls[0][3].aborted).toBe(false);
  expect(window.dispatchEvent(new window.Event("beforeunload", { cancelable: true }))).toBe(false);
  await act(async () => pending.reject(new Error("Transfert interrompu")));
  expect(dock.getByRole("alert")).toBeTruthy();
  fireEvent.click(dock.getByRole("button", { name: "Réessayer" }));
  const link = await dock.findByRole("link", { name: "Voir le chapitre" });
  expect(link.getAttribute("href")).toBe("/publications/chapter");
  expect(publish).toHaveBeenCalledTimes(2);
  expect(publish.mock.calls[1][1]).toEqual(publish.mock.calls[0][1]);
  expect(window.dispatchEvent(new window.Event("beforeunload", { cancelable: true }))).toBe(true);
  expect(router.state.location.pathname).toBe("/atelier");
  fireEvent.click(dock.getByRole("button", { name: "Fermer · La fugue" }));
  expect(ui.queryByRole("complementary", { name: "Suivi des publications" })).toBeNull();
});

test("le sélecteur distingue les séries aux titres proches et garde le titre du chapitre", async () => {
  const cloud = await mockDraft();
  const publish = spyOn(cloud, "publishSavedComic");
  const choices = delayedPage();
  const sequel = { ...series, _id: "suite", title: "Le Dernier Dragon · Les gardiens de la montagne", chapterCount: 12 };
  choices.resolve([series, sequel]);
  const { ui, button } = await mount(project, url, project.title, { queries: { "comicSeries:listMine": choices } });
  fireEvent.click(button("Publier"));
  const dialog = within(await ui.findByRole("dialog", { name: "Publier un chapitre" }));
  enterTitle(dialog.getByLabelText("Titre du chapitre"), "Les adieux");
  fireEvent.mouseDown(dialog.getByRole("button", { name: "Nouvelle série" }), { button: 0 });
  expect(await ui.findByRole("menuitemradio", { name: `${series.title} 2 chapitres` })).toBeTruthy();
  fireEvent.click(ui.getByRole("menuitemradio", { name: `${sequel.title} 12 chapitres` }));
  expect(await dialog.findByRole("button", { name: sequel.title })).toBeTruthy();
  expect(dialog.getByText("Ce projet deviendra le chapitre 13.")).toBeTruthy();
  expect(dialog.getByLabelText("Titre du chapitre").value).toBe("Les adieux");
  expect(publish).not.toHaveBeenCalled();
});

test("les modifications sont synchronisées après huit secondes sans publier", async () => {
  const cloud = await mockDraft();
  const upload = spyOn(cloud, "saveComicDraft").mockResolvedValue({ ...saved, revision: 4 });
  const publish = spyOn(cloud, "publishSavedComic");
  const { button } = await mount(saved, url, project.title);
  const timer = window.setTimeout.bind(window);
  spyOn(window, "setTimeout").mockImplementation((fn, delay, ...args) =>
    timer(fn, delay === 8000 ? 20 : delay, ...args));
  expect(upload).not.toHaveBeenCalled();
  fireEvent.click(button("Ajouter un texte"));
  await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
  expect(upload.mock.calls[0].slice(1)).toEqual([saved.draftKey, 3, false]);
  expect(publish).not.toHaveBeenCalled();
});

test("l’atelier distingue la publication du brouillon et attend une confirmation explicite", async () => {
  const cloud = await mockDraft();
  const publish = spyOn(cloud, "publishSavedComic").mockResolvedValue({ publicationId: "chapter" });
  const { ui, button, router } = await mount(saved, url, project.title);
  expect(await ui.findByText("Enregistré · Modifications non publiées")).toBeTruthy();
  fireEvent.click(button("Publier les modifications"));
  const dialog = within(await ui.findByRole("dialog"));
  expect(dialog.getByText("L’ancienne île")).toBeTruthy();
  expect(dialog.getByText(project.title)).toBeTruthy();
  const chapter = dialog.getByLabelText("Titre du chapitre");
  expect(chapter.value).toBe(saved.live.title);
  enterTitle(chapter, "L’île retrouvée");
  expect(publish).not.toHaveBeenCalled();
  expect(dialog.getByRole("checkbox").getAttribute("aria-checked")).toBe("false");
  fireEvent.click(dialog.getByRole("button", { name: "Publier les modifications" }));
  await waitFor(() => expect(publish).toHaveBeenCalledTimes(1));
  expect(publish.mock.calls[0][1]).toEqual({ chapterTitle: "L’île retrouvée", description: "Le début", notify: false });
  expect(router.state.location.pathname).toBe("/atelier");
});

test("restaurer une version rouvre les calques dans l’atelier sans publier", async () => {
  const cloud = await mockDraft();
  const versions = await import("@/lib/comic/versions");
  spyOn(versions, "versionSource").mockResolvedValue({ title: "Avant", pages: [newPage("Avant")] });
  const publish = spyOn(cloud, "publishSavedComic");
  const mutation = mock(async () => ({ ...saved, revision: 4, title: "Avant" }));
  const items = { page: [{ id: "ancienne", title: "Avant", at: 1, number: 1, editable: true, pageCount: 1 }], isDone: true, continueCursor: "" };
  const queries = { "comics/versions:history": { onUpdate: () => () => {}, localQueryResult: () => items } };
  const { ui, button, selected } = await mount(saved, url, project.title, { mutation, queries });
  fireEvent.mouseDown(button("Projet · " + project.title), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Historique des versions" }));
  fireEvent.click(await ui.findByRole("button", { name: "Restaurer" }));
  expect(mutation).not.toHaveBeenCalled();
  fireEvent.click(button("Restaurer en brouillon"));
  await selected("Avant");
  expect(mutation.mock.calls[0][1]).toEqual({ projectId: project._id, revision: 3, versionId: "ancienne" });
  expect(publish).not.toHaveBeenCalled();
});

test("un import ouvert dans un autre projet peut corriger un chapitre existant sans en publier un nouveau", async () => {
  const draft = { ...project, targetSeries: series._id };
  const target = { ...chapters[0], publicationVersion: 1, publishedRevision: 1 };
  const cloud = await mockDraft();
  cloud.loadComicDraft.mockImplementation(async ({ _id }) => ({
    title: _id === target._id ? target.title : draft.title, pages: [newPage("Départ")],
  }));
  const upload = spyOn(cloud, "saveComicDraft").mockResolvedValue({ ...target, revision: 2 });
  const publish = spyOn(cloud, "publishSavedComic");
  const { button, ui, router } = await mount(draft, url, project.title, { series, chapters: [target], drafts: [draft] });
  fireEvent.click(button("Publier"));
  fireEvent.click(await ui.findByRole("button", { name: "Corriger un chapitre existant" }));
  const picker = within(await ui.findByRole("dialog"));
  fireEvent.click(await picker.findByRole("button", { name: /Ch. 1.*Le sommet/ }));
  const apply = await ui.findByRole("button", { name: "Remplacer le brouillon" });
  expect(router.state.location.search.projet).toBe(target._id);
  expect(upload).not.toHaveBeenCalled();
  fireEvent.click(apply);
  await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
  expect(upload.mock.calls[0][0]).toMatchObject({ title: draft.title, targetSeries: series._id });
  expect(upload.mock.calls[0].slice(1)).toEqual([target.draftKey, 1, true]);
  expect(publish).not.toHaveBeenCalled();
});

test("le réimport demande une décision et conserve une copie locale avant remplacement", async () => {
  const page = newSequence(0, "scene");
  await writeDraft(currentDraftKey, {
    draftKey: crypto.randomUUID(), comic: { title: "L’orage", webtoon: true, pages: [page] },
  });
  const webtoon = await import("@/lib/comic/webtoon");
  const corrected = newSequence(0, "dialogue");
  spyOn(webtoon, "importSequences").mockResolvedValue([corrected]);
  const { ui } = await mount();
  fireEvent.change(document.querySelector('input[type="file"][multiple]'), { target: { files: [new File(["x"], "01.png")] } });
  const dialog = within(await ui.findByRole("dialog"));
  expect(dialog.getByRole("button", { name: /Ajouter à la suite/ })).toBeTruthy();
  expect(dialog.getByRole("button", { name: "Créer un nouveau chapitre" })).toBeTruthy();
  expect((await readDraft(currentDraftKey)).comic.pages[0].id).toBe(page.id);
  fireEvent.click(dialog.getByRole("button", { name: "Remplacer le contenu du brouillon" }));
  await waitFor(async () => expect((await readDraft(currentDraftKey)).comic.pages.map(p => p.id)).toEqual([corrected.id]));
  expect((await listLocalDrafts()).map(draft => draft.title)).toContain("L’orage · Sauvegarde");
});
