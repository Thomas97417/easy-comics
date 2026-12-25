import { expect, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { newPage } from "@/lib/comic/model";
import { draftStorageKey, readDraft, writeDraft } from "@/lib/comic/storage";
import { patterns, startPattern } from "@/lib/comic/story/templates";
import { chapters, delayedPage, mockSeries, mount, project, series, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openBoard } from "./board-test-utils";

setupProjectTabs();

async function setup(options = {}) {
  const download = await mockSeries(options.drafts);
  const first = chapters[0];
  const studio = await mount(first, "/atelier?projet=" + first._id, first.title, { series, chapters, ...options });
  await openBoard(studio);
  const body = within(document.body);
  const dialog = () => within(body.getByRole("dialog", { name: "Scénario et dialogues" }));
  const button = name => dialog().getByRole("button", { name });
  const click = name => fireEvent.click(button(name));
  async function ready(name) {
    await waitFor(() => expect(button(name).disabled).toBe(false), { timeout: 2000 });
  }
  async function chapter(number) {
    await waitFor(() => expect(dialog().getByRole("tab", { name: "Chapitre" }).title).toStartWith("Chapitre " + number + " ·"),
      { timeout: 2000 });
  }
  async function menu() {
    fireEvent.mouseDown(button("Choisir un chapitre"), { button: 0 });
    return within(await body.findByRole("menu"));
  }
  return { ...studio, download, button, click, dialog, ready, chapter, menu };
}

test("les flèches changent de projet et retrouvent la saisie, le zoom et la position de chaque trame", async () => {
  window.PointerEvent ??= window.MouseEvent;
  const { click, dialog, button, ready, chapter, download, router } = await setup();
  await ready("Chapitre suivant");
  expect(button("Chapitre précédent").disabled).toBe(true);
  click("Utiliser cette trame");
  click("Zoomer");
  const canvas = dialog().getByRole("group", { name: "Trame narrative" });
  fireEvent.pointerDown(canvas, { button: 0, clientX: 120, clientY: 130 });
  fireEvent.pointerMove(canvas, { clientX: 210, clientY: 160 });
  fireEvent.pointerUp(canvas, { clientX: 210, clientY: 160 });
  const position = () => button("Carte · Le secret").closest("[data-beat]").parentElement.style.transform;
  const first = position();
  expect(first).toContain("translate(90px,30px) scale(1.25)");
  const field = dialog().getByLabelText("Titre de la carte");
  field.focus();
  fireEvent.input(field, { target: { value: "Sans attendre" } });
  fireEvent.keyUp(field, { key: "End" });
  click("Chapitre suivant");
  await chapter(2);
  expect(router.state.location.search.projet).toBe(chapters[1]._id);
  await ready("Chapitre précédent");
  expect(button("Chapitre suivant").disabled).toBe(true);
  click("Utiliser cette trame");
  click("Dézoomer");
  const second = position();
  expect(second).toContain("scale(0.8)");
  click("Chapitre précédent");
  await chapter(1);
  expect(button("Carte · Sans attendre")).toBeTruthy();
  expect(position()).toBe(first);
  await ready("Chapitre suivant");
  click("Chapitre suivant");
  await chapter(2);
  expect(position()).toBe(second);
  expect(download).toHaveBeenCalledTimes(2);
});

test("le menu ouvre les brouillons locaux et du compte, puis crée un chapitre de la même série", async () => {
  const key = crypto.randomUUID();
  await writeDraft(draftStorageKey(key), { draftKey: key,
    comic: { targetSeries: series._id, title: "Sur la grève", pages: [newPage("Écume")] } });
  const { menu, chapter, router, dialog, ready } = await setup({ drafts: [{ ...project, targetSeries: series._id }] });
  await ready("Chapitre suivant");
  let list = await menu();
  expect(list.getByRole("menuitem", { name: /Sous la coquille/ })).toBeTruthy();
  fireEvent.click(list.getByRole("menuitem", { name: /Sur la grève/ }));
  await chapter(3);
  expect(router.state.location.search.brouillon).toBe(key);
  await ready("Chapitre précédent");
  list = await menu();
  fireEvent.click(list.getByRole("menuitem", { name: /Le rivage/ }));
  await waitFor(() => expect(dialog().getByRole("tab", { name: "Chapitre" }).title).toContain(project.title));
  expect(router.state.location.search.projet).toBe(project._id);
  list = await menu();
  fireEvent.click(list.getByRole("menuitem", { name: "Nouveau chapitre" }));
  await waitFor(() => expect(dialog().getByRole("tab", { name: "Chapitre" }).title).toContain("Sans titre"));
  const { brouillon, serie } = router.state.location.search;
  expect(brouillon).not.toBe(key);
  expect(serie).toBe(series._id);
  await waitFor(async () => expect((await readDraft(draftStorageKey(brouillon))).comic.targetSeries).toBe(series._id));
});

test("le double-clic dans la série attend l’enregistrement avant d’ouvrir le chapitre associé", async () => {
  const plot = startPattern(patterns[0]);
  plot.beats[0].chapter = 2;
  const saved = Promise.withResolvers();
  const calls = [];
  const { dialog, button, router, chapter } = await setup({
    series: { ...series, plotRevision: 3, plot },
    mutation: (ref, args) => {
      if (getFunctionName(ref) === "comicSeries:saveStoryPlan") calls.push(args);
      return saved.promise;
    },
  });
  fireEvent.click(dialog().getByRole("tab", { name: "Série" }));
  fireEvent.click(button("Déplier · Scénario de la série"));
  const field = dialog().getByLabelText("Scénario de la série");
  field.focus();
  fireEvent.input(field, { target: { value: "La forêt réapparaît." } });
  fireEvent.keyUp(field, { key: "End" });
  fireEvent.doubleClick(button("Carte · La promesse"));
  await waitFor(() => expect(calls).toHaveLength(1));
  expect(JSON.parse(calls[0].data).summary).toBe("La forêt réapparaît.");
  expect(router.state.location.search.projet).toBe(chapters[0]._id);
  await act(async () => saved.resolve(4));
  await chapter(2);
  expect(dialog().getByRole("tab", { name: "Chapitre", selected: true })).toBeTruthy();
});

test("la navigation charge la suite des chapitres et garde la vue des dialogues", async () => {
  const first = delayedPage(), second = delayedPage();
  const row = ({ _id, title, chapter }) => ({ projectId: _id, title, chapter });
  first.resolve([row(chapters[0])], "suite");
  second.resolve([row(chapters[1])]);
  const { click, ready, dialog, chapter } = await setup({
    queries: { "comicSeries:studioChapters": first, "comicSeries:studioChapters:suite": second },
  });
  fireEvent.click(dialog().getByRole("tab", { name: "Pages et dialogues" }));
  await ready("Chapitre suivant");
  click("Chapitre suivant");
  await chapter(2);
  expect(dialog().getByRole("tab", { name: "Pages et dialogues", selected: true })).toBeTruthy();
});

test("une carte visant le prochain numéro laisse choisir entre les brouillons disponibles", async () => {
  const plot = startPattern(patterns[0]);
  plot.beats[0].chapter = 3;
  const drafts = [project, { ...project, _id: "other", draftKey: crypto.randomUUID(), title: "L’épilogue" }]
    .map(item => ({ ...item, targetSeries: series._id }));
  const { dialog, button, router, chapter } = await setup({ drafts, series: { ...series, plotRevision: 1, plot } });
  fireEvent.click(dialog().getByRole("tab", { name: "Série" }));
  fireEvent.doubleClick(button("Carte · La promesse"));
  const menu = within(await within(document.body).findByRole("menu"));
  expect(menu.getByRole("menuitem", { name: /Le rivage/ })).toBeTruthy();
  expect(router.state.location.search.projet).toBe(chapters[0]._id);
  fireEvent.click(menu.getByRole("menuitem", { name: /L’épilogue/ }));
  await chapter(3);
  expect(router.state.location.search.projet).toBe("other");
});

test("si la sauvegarde échoue, la série reste ouverte avec les modifications et permet de réessayer", async () => {
  let attempts = 0;
  const { click, dialog, ready, chapter, router } = await setup({
    series: { ...series, plotRevision: 1 },
    mutation: async () => {
      if (!attempts++) throw new Error("Hors ligne");
      return 2;
    },
  });
  await ready("Chapitre suivant");
  fireEvent.click(dialog().getByRole("tab", { name: "Série" }));
  click("Utiliser cette trame");
  click("Chapitre suivant");
  expect(await dialog().findByRole("alert")).toBeTruthy();
  expect(router.state.location.search.projet).toBe(chapters[0]._id);
  expect(dialog().getByRole("button", { name: "Carte · La promesse" })).toBeTruthy();
  click("Enregistrer");
  await waitFor(() => expect(dialog().queryByRole("alert")).toBeNull());
  click("Chapitre suivant");
  await chapter(2);
  expect(attempts).toBe(2);
});
