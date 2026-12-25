import { expect, spyOn, test } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { currentDraftKey, readDraft, writeDraft } from "@/lib/comic/storage";
import { emptyPlan } from "@/lib/comic/story/plan";
import { delayedPage, mount, project, series, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openBoard } from "./board-test-utils";

setupProjectTabs();

const link = "Rattacher à une série";
const destination = { ...series, plotRevision: 0 };

async function setup({ options = [destination], target = destination, mutation, cloud = false } = {}) {
  window.PointerEvent ??= window.MouseEvent;
  const list = delayedPage();
  list.resolve(options);
  const studio = await mount(project, cloud ? "/atelier?projet=" + project._id : "/atelier", cloud ? project.title : "L’orage",
    { series: target, queries: { "comicSeries:listMine": list }, mutation });
  const board = await openBoard(studio);
  async function pick() {
    board.click(link);
    const popup = within(await studio.ui.findByRole("dialog", { name: link }));
    return {
      popup,
      click: name => fireEvent.click(popup.getByRole("button", { name })),
      title(value) {
        const input = popup.getByRole("textbox", { name: "Titre de la série" });
        input.focus();
        fireEvent.input(input, { target: { value } });
        fireEvent.keyUp(input, { key: value.at(-1) });
      },
    };
  }
  const linked = () => board.dialog.findByRole("button", { name: "Choisir un chapitre" });
  return { ...board, studio, pick, linked };
}

test("rattacher le brouillon local conserve ses planches, sa trame et son historique dans le même onglet", async () => {
  const { pick, linked, dialog, click, studio } = await setup();
  const before = await readDraft(currentDraftKey);
  click("Utiliser cette trame");
  const form = await pick();
  expect(form.popup.getByRole("button", { name: "Rattacher le projet" }).disabled).toBe(true);
  form.click(/Le Dernier Dragon/);
  form.click("Rattacher le projet");
  await linked();
  expect(dialog.getByRole("tab", { name: "Chapitre" }).title).toBe("Chapitre 3 · L’orage · Brouillon");
  expect(studio.router.state.location.href).toBe("/atelier");
  expect(dialog.queryByRole("button", { name: link })).toBeNull();
  await waitFor(async () => {
    const draft = await readDraft(currentDraftKey);
    expect(draft.cloud).toBeUndefined();
    expect(draft.draftKey).toBe(before.draftKey);
    expect(draft.comic.pages).toEqual(before.comic.pages);
    expect(draft.comic.targetSeries).toBe(series._id);
    expect(draft.comic.plot.beats).toHaveLength(4);
  });
  click("Annuler");
  await waitFor(async () => expect((await readDraft(currentDraftKey)).comic.plot).toBeUndefined());
  expect((await readDraft(currentDraftKey)).comic.targetSeries).toBe(series._id);
});

test("créer la première série webtoon depuis la vue Série reprend sa trame privée", async () => {
  const draft = await readDraft(currentDraftKey);
  await writeDraft(currentDraftKey, { ...draft, comic: { ...draft.comic, webtoon: true } });
  const target = { ...destination, chapterCount: 0, webtoon: true };
  const calls = [];
  const { pick, linked, dialog, click, tab } = await setup({ target, options: [], mutation: async (ref, args) => {
    calls.push([getFunctionName(ref), args]);
    return calls.length === 1 ? target : 1;
  } });
  tab("Série");
  click("Utiliser cette trame");
  const form = await pick();
  form.title("   ");
  expect(form.popup.getByRole("button", { name: "Créer et rattacher" }).disabled).toBe(true);
  form.title("  Le Dernier Dragon  ");
  expect(form.popup.getByRole("button", { name: "Créer et rattacher" }).disabled).toBe(false);
  form.click("Créer et rattacher");
  await linked();
  expect(dialog.getByRole("tab", { name: "Série", selected: true })).toBeTruthy();
  expect(await dialog.findByRole("button", { name: "Carte · La promesse" })).toBeTruthy();
  click("Terminer");
  await waitFor(() => expect(calls).toHaveLength(2));
  expect(calls[0]).toEqual(["comicSeries:create", { title: target.title, webtoon: true, description: "" }]);
  expect(calls[1][0]).toBe("comicSeries:saveStoryPlan");
  expect(calls[1][1]).toMatchObject({ seriesId: series._id, revision: 0 });
  expect(JSON.parse(calls[1][1].data).beats).toHaveLength(4);
});

test("le rattachement sur le compte conserve la trame distante et enregistre la bonne révision", async () => {
  const draft = await readDraft(currentDraftKey);
  const comic = { ...draft.comic, title: project.title, seriesPlot: { ...emptyPlan, summary: "Copie locale" } };
  const cloud = await import("@/lib/comic/cloud");
  spyOn(cloud, "loadComicDraft").mockResolvedValue(comic);
  const upload = spyOn(cloud, "saveComicDraft").mockResolvedValue({ ...project, revision: 2, targetSeries: series._id });
  const target = { ...destination, plotRevision: 4, plot: { ...emptyPlan, summary: "La trame partagée" } };
  const { pick, linked, tab, click, dialog } = await setup({ cloud: true, target });
  const form = await pick();
  form.click(/Le Dernier Dragon/);
  form.click("Rattacher le projet");
  await linked();
  expect(upload).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenCalledWith({ ...comic, targetSeries: series._id }, project.draftKey, 1, false);
  tab("Série");
  click("Déplier · Résumé de l’intrigue");
  expect(dialog.getByLabelText("Résumé de l’intrigue").value).toBe("La trame partagée");
  expect(dialog.queryByText("Enregistrer")).toBeNull();
});

test("une erreur de sauvegarde après création permet de réessayer sans créer de doublon", async () => {
  const cloud = await import("@/lib/comic/cloud");
  const draft = await readDraft(currentDraftKey);
  const upload = spyOn(cloud, "saveComicDraft").mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValue({ ...project, title: draft.comic.title, draftKey: draft.draftKey, targetSeries: series._id });
  const calls = [];
  const { pick, linked } = await setup({ mutation: async (ref) => { calls.push(getFunctionName(ref)); return destination; } });
  const form = await pick();
  fireEvent.click(form.popup.getByRole("tab", { name: "Créer une série" }));
  form.title(series.title);
  fireEvent.click(form.popup.getByRole("checkbox"));
  form.click("Créer et rattacher");
  expect((await form.popup.findByRole("alert")).textContent).toContain("Série créée");
  expect((await readDraft(currentDraftKey)).comic.targetSeries).toBeUndefined();
  form.click("Rattacher le projet");
  await linked();
  expect(calls).toEqual(["comicSeries:create"]);
  expect(upload).toHaveBeenCalledTimes(2);
});

test("un invité retrouve le chemin de connexion, sans quitter le scénario à l’ouverture", async () => {
  const studio = await mount();
  const { click } = await openBoard(studio);
  click(link);
  const popup = within(await studio.ui.findByRole("dialog", { name: link }));
  expect(popup.getByRole("link", { name: "Se connecter" }).getAttribute("href")).toContain("/sign-in");
  expect(studio.router.state.location.href).toBe("/atelier");
});
