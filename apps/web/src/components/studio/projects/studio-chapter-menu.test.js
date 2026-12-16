import { expect, spyOn, test } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import { draftStorageKey, readDraft } from "@/lib/comic/storage";
import { mount, project, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

const series = { _id: "dragon", title: "Le Dernier Dragon", chapterCount: 2, publishedChapterCount: 2 };
const chapters = ["Le sommet des cendres", "Sous la coquille"].map((title, index) => ({
  ...project, title, _id: "project-" + index, draftKey: crypto.randomUUID(), chapter: index + 1,
  seriesId: series._id, publicationId: "chapter-" + index,
}));

async function mockSeries() {
  const cloud = await import("@/lib/comic/cloud");
  return spyOn(cloud, "loadComicDraft").mockImplementation(async ({ _id }) => ({
    title: chapters.find((item) => item._id === _id).title,
    pages: [newPage("Départ")],
  }));
}

test("l’en-tête sépare série et chapitre et réutilise l’onglet du chapitre déjà ouvert", async () => {
  const download = await mockSeries();
  const [first, second] = chapters;
  const { ui, button, selected, router } = await mount(second, "/atelier?projet=" + second._id, second.title, { series, chapters });
  const seriesMenu = await ui.findByRole("button", { name: "Série · Le Dernier Dragon" });
  fireEvent.mouseDown(seriesMenu, { button: 0 });
  await ui.findByRole("menuitem", { name: "Voir la série" });
  expect(ui.queryByRole("menuitem", { name: /Nouveau projet|Ouvrir un projet|Ouvrir un exemple/ })).toBeNull();
  fireEvent.keyDown(ui.getByRole("menu"), { key: "Escape" });
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());

  fireEvent.mouseDown(button("Chapitre 2 · Sous la coquille"), { button: 0 });
  const current = await ui.findByRole("menuitem", { name: /Sous la coquille/ });
  expect(current.getAttribute("aria-current")).toBe("true");
  fireEvent.click(ui.getByRole("menuitem", { name: /Le sommet des cendres/ }));
  await selected(first.title);
  expect(ui.queryByRole("menu")).toBeNull();
  expect(router.state.location.search.projet).toBe(first._id);
  fireEvent.mouseDown(button("Chapitre 1 · Le sommet des cendres"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: /Sous la coquille/ }));
  await selected(second.title);
  expect(ui.queryByRole("menu")).toBeNull();
  expect(router.state.location.search.projet).toBe(second._id);
  expect(ui.getAllByRole("tab")).toHaveLength(2);
  expect(download).toHaveBeenCalledTimes(2);
});

test("un brouillon destiné à une série affiche le prochain numéro et ouvre les chapitres précédents", async () => {
  await mockSeries();
  const url = `/atelier?brouillon=${crypto.randomUUID()}&serie=${series._id}`;
  const { ui, selected } = await mount(project, url, "Sans titre", { series, chapters });
  const trigger = await ui.findByRole("button", { name: "Chapitre 3 · Sans titre · Brouillon" });
  fireEvent.mouseDown(trigger, { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: /Sous la coquille/ }));
  await selected(chapters[1].title);
  expect(ui.getAllByRole("tab")).toHaveLength(2);
});

for (const webtoon of [false, true]) {
  test(`Nouveau chapitre ouvre le prochain brouillon ${webtoon ? "webtoon" : "BD"} dans un onglet distinct`, async () => {
    await mockSeries();
    const first = chapters[0];
    const collection = { series: { ...series, webtoon: webtoon || undefined }, chapters };
    const { ui, router, selected, button } = await mount(first, "/atelier?projet=" + first._id, first.title, collection);
    fireEvent.mouseDown(await ui.findByRole("button", { name: /Chapitre 1 ·/ }), { button: 0 });
    const create = await ui.findByRole("menuitem", { name: "Nouveau chapitre" });
    expect(ui.getAllByRole("menuitem").at(-1)).toBe(create);
    fireEvent.click(create);

    await selected("Sans titre");
    expect(ui.queryByRole("menu")).toBeNull();
    expect(ui.getAllByRole("tab")).toHaveLength(2);
    expect(button("Chapitre 3 · Sans titre · Brouillon")).toBeTruthy();
    const { brouillon, serie, projet } = router.state.location.search;
    expect(serie).toBe(series._id);
    expect(projet).toBeUndefined();
    expect(brouillon).not.toBe(first.draftKey);
    await waitFor(() => expect(button("Fermer Sans titre").disabled).toBe(false));
    const { comic } = await readDraft(draftStorageKey(brouillon));
    expect(comic.targetSeries).toBe(series._id);
    expect(!!comic.webtoon).toBe(webtoon);
    expect(comic.pages).toHaveLength(1);
    expect(comic.pages[0].layers).toHaveLength(0);
    fireEvent.click(ui.getByRole("tab", { name: first.title }));
    await selected(first.title);
    expect(router.state.location.search.projet).toBe(first._id);
  });
}
