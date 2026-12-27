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
  const dialog = () => within(body.getByRole("dialog", { name: "Trame" }));
  const button = name => dialog().getByRole("button", { name });
  const click = name => fireEvent.click(button(name));
  async function ready(name) {
    await waitFor(() => expect(button(name).disabled).toBe(false), { timeout: 2000 });
  }
  async function chapter(number) {
    await waitFor(() => expect(button("Choisir un chapitre").title).toStartWith("Chapitre " + number + " ·"),
      { timeout: 2000 });
  }
  async function menu() {
    fireEvent.mouseDown(button("Choisir un chapitre"), { button: 0 });
    return within(await body.findByRole("menu"));
  }
  return { ...studio, download, button, click, dialog, ready, chapter, menu };
}

test("les quatre vues et le sélecteur de chapitre se pilotent séparément", async () => {
  const { dialog, button, menu, ready } = await setup();
  await ready("Chapitre suivant");
  const tabs = within(dialog().getByRole("tablist", { name: "Vues de la trame" }));
  expect(tabs.getAllByRole("tab")).toHaveLength(4);
  expect(tabs.queryByRole("button")).toBeNull();
  fireEvent.click(tabs.getByRole("tab", { name: "Chapitre", selected: true }));
  expect(button("Choisir un chapitre").getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(tabs.getByRole("tab", { name: "Pages et dialogues" }));
  const list = await menu();
  fireEvent.click(list.getByRole("menuitem", { current: true }));
  expect(tabs.getByRole("tab", { name: "Pages et dialogues", selected: true })).toBeTruthy();
});

test("le sélecteur retire la série et le numéro du titre sans renommer le projet", async () => {
  const second = { ...chapters[1], title: "Ligne Zéro · 02 · Huit secondes" };
  const { button, menu, ready, download, selected } = await setup({
    series: { ...series, title: "Ligne Zéro" }, chapters: [chapters[0], second],
  });
  await ready("Chapitre suivant");
  download.mockResolvedValueOnce({ title: second.title, pages: [newPage("Départ")] });
  const label = "Ch. 2 · Huit secondes";
  fireEvent.click((await menu()).getByRole("menuitem", { name: label }));
  await selected(second.title);
  await ready("Chapitre précédent");
  expect(button("Choisir un chapitre").textContent).toBe(label);
  expect(button("Choisir un chapitre").title).toBe("Chapitre 2 · Huit secondes");
  expect((await menu()).getByRole("menuitem", { current: true }).textContent).toBe(label);
});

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
  const { menu, chapter, router, button, ready } = await setup({ drafts: [{ ...project, targetSeries: series._id }] });
  await ready("Chapitre suivant");
  let list = await menu();
  expect(list.getByRole("menuitem", { name: /Sous la coquille/ })).toBeTruthy();
  fireEvent.click(list.getByRole("menuitem", { name: /Sur la grève/ }));
  await chapter(3);
  expect(router.state.location.search.brouillon).toBe(key);
  await ready("Chapitre précédent");
  list = await menu();
  fireEvent.click(list.getByRole("menuitem", { name: /Le rivage/ }));
  await waitFor(() => expect(button("Choisir un chapitre").title).toContain(project.title));
  expect(router.state.location.search.projet).toBe(project._id);
  list = await menu();
  fireEvent.click(list.getByRole("menuitem", { name: "Nouveau chapitre" }));
  await waitFor(() => expect(button("Choisir un chapitre").title).toContain("Sans titre"));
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
  fireEvent.click(button("Déplier · Résumé de l’intrigue"));
  const field = dialog().getByLabelText("Résumé de l’intrigue");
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

test("développer une carte ouvre le chapitre prévu et y retrouve la scène sans doublon", async () => {
  const plot = startPattern(patterns[0]);
  plot.beats[0].chapter = 2;
  plot.beats[0].character = "Émile";
  const { dialog, click, button, chapter, ready, router } = await setup({ series: { ...series, plotRevision: 1, plot } });
  const tab = name => fireEvent.click(dialog().getByRole("tab", { name }));
  await ready("Chapitre suivant");
  tab("Série");
  click("Carte · La promesse");
  click("Développer dans le chapitre 2");
  await chapter(2);
  expect(router.state.location.search.projet).toBe(chapters[1]._id);
  expect(dialog().getByLabelText("Personnage ou point de vue").value).toBe("Émile");
  expect(button("Carte · La promesse").getAttribute("aria-pressed")).toBe("true");
  click("Créer une page pour la carte");
  tab("Série");
  click("Carte · La promesse");
  expect(button("Carte · La promesse").getAttribute("aria-description")).toContain("Page associée");
  click("Voir la scène du chapitre 2");
  await ready("Chapitre précédent");
  click("Chapitre précédent");
  await chapter(1);
  expect(dialog().queryByRole("button", { name: "Carte · La promesse" })).toBeNull();
  tab("Série");
  click("Carte · La promesse");
  await ready("Voir la scène du chapitre 2");
  click("Voir la scène du chapitre 2");
  await chapter(2);
  expect(dialog().getAllByRole("button", { name: "Carte · La promesse" })).toHaveLength(1);
  expect(button("Voir les dialogues de la scène")).toBeTruthy();
});

test("développer au prochain numéro attend le choix du brouillon, sans proposer un autre chapitre", async () => {
  const plot = startPattern(patterns[0]);
  plot.beats[0].chapter = 3;
  const drafts = [project, { ...project, _id: "other", draftKey: crypto.randomUUID(), title: "L’épilogue" }]
    .map(item => ({ ...item, targetSeries: series._id }));
  const { dialog, click, chapter, router } = await setup({ drafts, series: { ...series, plotRevision: 1, plot } });
  fireEvent.click(dialog().getByRole("tab", { name: "Série" }));
  click("Carte · La promesse");
  click("Développer dans le chapitre 3");
  const menu = within(await within(document.body).findByRole("menu"));
  expect(menu.queryByRole("menuitem", { name: /Sous la coquille/ })).toBeNull();
  fireEvent.click(menu.getByRole("menuitem", { name: /L’épilogue/ }));
  await chapter(3);
  expect(router.state.location.search.projet).toBe("other");
  expect(dialog().getByLabelText("Titre de la carte").value).toBe("La promesse");
});

test("changer le chapitre prévu puis créer le nouveau brouillon conserve le lien avec la série", async () => {
  const { dialog, click, button, chapter, ready, router } = await setup();
  await ready("Chapitre suivant");
  fireEvent.click(dialog().getByRole("tab", { name: "Série" }));
  click("Utiliser cette trame");
  fireEvent.mouseDown(button("Choisir un autre chapitre"), { button: 0 });
  const choices = within(await within(document.body).findByRole("menu"));
  fireEvent.click(choices.getByRole("menuitem", { name: /Prochain chapitre/ }));
  expect(dialog().getByLabelText("Chapitre prévu").value).toBe("3");
  click("Développer dans le chapitre 3");
  const next = await within(document.body).findByRole("menuitem", { name: "Nouveau chapitre" });
  fireEvent.click(next);
  await chapter(3);
  expect(router.state.location.search.serie).toBe(series._id);
  expect(dialog().getByLabelText("Titre de la carte").value).toBe("La promesse");
  click("Série · La promesse");
  expect(button("Voir la scène du chapitre 3")).toBeTruthy();
});

test("l’accueil reprend les événements prévus puis le scénario garde les scènes restantes", async () => {
  const plot = startPattern(patterns[0]);
  plot.beats[0].chapter = plot.beats[1].chapter = 1;
  plot.beats[2].chapter = 2;
  const { dialog, click, button } = await setup({ series: { ...series, plotRevision: 1, plot } });
  expect(button("Choisir un modèle")).toBeTruthy();
  expect(dialog().queryByRole("button", { name: "Développer · Le secret" })).toBeNull();
  click("Développer · La promesse");
  click("Vue d’ensemble");
  click("Développer · Le premier obstacle");
  expect(button("Carte · Le premier obstacle").getAttribute("aria-pressed")).toBe("true");
  expect(dialog().getByText("2 cartes · 0 lien")).toBeTruthy();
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
