import { expect, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { moveDraft } from "@/lib/comic/draft-folders";
import { currentDraftKey, draftStorageKey, listLocalDrafts, readDraft, writeDraft } from "@/lib/comic/storage";
import { createChapterDraft } from "@/lib/comic/story/chapter-drafts";
import { emptyPlan } from "@/lib/comic/story/plan";
import { blankComic } from "@/lib/comic/webtoon";
import { mockSeries, mount, project, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openBoard } from "./board-test-utils";

setupProjectTabs();

async function family({ current = false, third = false } = {}) {
  const first = { number: 1, title: "L’admission", draftKey: crypto.randomUUID() };
  const key = current ? currentDraftKey : draftStorageKey(first.draftKey);
  const comic = { ...blankComic(true), title: first.title };
  await writeDraft(key, { draftKey: first.draftKey, comic });
  const address = { ownerId: project.ownerId, draftKey: first.draftKey };
  async function add(number, title) {
    const destination = { source: 1, number, title, action: "auto", draftKey: crypto.randomUUID() };
    await createChapterDraft(address, first, comic, destination, emptyPlan, emptyPlan);
    return destination.draftKey;
  }
  // Création dans le désordre pour vérifier le tri par numéro et les éventuels trous.
  const last = third && await add(4, "Le registre");
  const second = await add(2, "Le casier 17");
  const url = "/atelier?brouillon=" + second + "&webtoon=true";
  const studio = await mount(project, url, "Chapitre 2 · Le casier 17");
  await openBoard(studio);
  const body = within(document.body);
  const dialog = () => within(body.getByRole("dialog", { name: "Trame" }));
  const button = name => dialog().getByRole("button", { name });
  const selector = () => button("Choisir un chapitre");
  const click = name => fireEvent.click(button(name));
  async function at(label) {
    await waitFor(() => expect(selector().textContent).toBe(label), { timeout: 2000 });
  }
  async function menu() {
    fireEvent.mouseDown(selector(), { button: 0 });
    return within(await body.findByRole("menu"));
  }
  await at("Ch. 2 · Le casier 17");
  return { ...studio, first, key, second, last, at, button, click, selector, dialog, menu };
}

test("les flèches et le menu parcourent seulement les brouillons liés en conservant la vue et les projets", async () => {
  const { router, click, at, first, second, key, button, dialog, menu, selector } = await family();
  const original = await readDraft(key);
  expect(selector().title).toContain("Chapitre 2 · Le casier 17");
  expect(button("Chapitre suivant").disabled).toBe(true);
  expect(button("Rattacher à une série")).toBeTruthy();
  const choices = await menu();
  expect(choices.getAllByRole("menuitem").map(item => item.textContent)).toEqual(["Ch. 1 · L’admission", "Ch. 2 · Le casier 17"]);
  expect(choices.getByRole("menuitem", { current: true }).textContent).toBe("Ch. 2 · Le casier 17");
  fireEvent.click(choices.getByRole("menuitem", { name: /L’admission/ }));
  await at("Ch. 1 · L’admission");
  expect(router.state.location.search.brouillon).toBe(first.draftKey);
  expect(router.state.location.search.serie).toBeUndefined();
  expect(button("Chapitre précédent").disabled).toBe(true);
  fireEvent.click(dialog().getByRole("tab", { name: "Pages et dialogues" }));
  click("Chapitre suivant");
  await at("Ch. 2 · Le casier 17");
  expect(router.state.location.search.brouillon).toBe(second);
  expect(dialog().getByRole("tab", { name: "Pages et dialogues", selected: true })).toBeTruthy();
  click("Chapitre précédent");
  await at("Ch. 1 · L’admission");
  expect((await readDraft(key)).comic).toEqual(original.comic);
  expect((await readDraft(draftStorageKey(second))).comic.targetSeries).toBeUndefined();
});

test("les numéros restent ordonnés et le sélecteur suit les renommages et l’archivage sur cet appareil", async () => {
  const { router, at, key, click, last, button, menu } = await family({ current: true, third: true });
  const source = await readDraft(key);
  await act(async () => writeDraft(key, { ...source, comic: { ...source.comic, title: "La rentrée" } }));
  const choices = await menu();
  expect(choices.getAllByRole("menuitem").map(item => item.textContent))
    .toEqual(["Ch. 1 · La rentrée", "Ch. 2 · Le casier 17", "Ch. 4 · Le registre"]);
  fireEvent.click(choices.getByRole("menuitem", { name: /Le registre/ }));
  await at("Ch. 4 · Le registre");
  expect(router.state.location.search.brouillon).toBe(last);
  click("Chapitre précédent");
  await at("Ch. 2 · Le casier 17");
  const item = (await listLocalDrafts()).find(item => item.draftKey === last);
  await act(async () => moveDraft(item, undefined, "archive"));
  await waitFor(() => expect(button("Chapitre suivant").disabled).toBe(true));
  click("Chapitre précédent");
  await at("Ch. 1 · La rentrée");
  expect(router.state.location.search.brouillon).toBeUndefined();
  expect((await readDraft(key)).draftKey).toBe(source.draftKey);
});

test("un chapitre local permet de retrouver son premier chapitre enregistré sur le compte sans série", async () => {
  const first = { number: 1, title: project.title, draftKey: project.draftKey, projectId: project._id };
  const second = { source: 1, number: 2, title: "L’île", action: "auto", draftKey: crypto.randomUUID() };
  await createChapterDraft({ ownerId: project.ownerId, draftKey: first.draftKey },
    first, blankComic(), second, emptyPlan, emptyPlan);
  const download = await mockSeries([project]);
  const studio = await mount(project, "/atelier?brouillon=" + second.draftKey, "Chapitre 2 · L’île");
  const { dialog } = await openBoard(studio);
  fireEvent.click(await dialog.findByRole("button", { name: "Chapitre précédent" }));
  const selector = () => studio.ui.getByRole("button", { name: "Choisir un chapitre" });
  await waitFor(() => expect(selector().textContent).toBe("Ch. 1 · Le rivage"));
  expect(studio.router.state.location.search.projet).toBe(project._id);
  expect(download).toHaveBeenCalledTimes(1);
  fireEvent.click(studio.ui.getByRole("button", { name: "Chapitre suivant" }));
  await waitFor(() => expect(selector().textContent).toBe("Ch. 2 · L’île"));
  expect(studio.router.state.location.search.brouillon).toBe(second.draftKey);
});

test("un projet isolé affiche le numéro et le titre sans proposer les brouillons étrangers", async () => {
  const studio = await mount(project);
  const { dialog } = await openBoard(studio);
  expect(await dialog.findByText("Ch. 1")).toBeTruthy();
  expect(dialog.getByTitle("Chapitre 1 · L’orage")).toBeTruthy();
  expect(dialog.queryByRole("button", { name: "Choisir un chapitre" })).toBeNull();
});
