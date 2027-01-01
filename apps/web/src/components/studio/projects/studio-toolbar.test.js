import { expect, spyOn, test } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import { readDraft, writeDraft } from "@/lib/comic/storage";
import { chapters, delayedPage, mockSeries, mount, project, series, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

const chapter = { ...chapters[0], publishedRevision: 1, publicationVersion: 3 };
const url = "/atelier?projet=" + chapter._id;

async function openChapter(item = chapter) {
  await mockSeries();
  return mount(item, url, item.title, { series, chapters: [item] });
}

test("un chapitre à jour ouvre la lecture et retrouve l’historique dans son menu", async () => {
  const { ui, button } = await openChapter();
  const bar = within(ui.getByRole("banner"));
  const sidebar = within(ui.getByRole("complementary", { name: "Navigation de l’atelier" }));
  expect(await sidebar.findByText("Enregistré · En ligne")).toBeTruthy();
  expect(bar.queryByText("Enregistré · En ligne")).toBeNull();
  expect(bar.queryByRole("link", { name: "Voir en ligne" })).toBeNull();
  expect(sidebar.getByRole("link", { name: "Voir en ligne" }).getAttribute("href")).toBe("/publications/" + chapter.publicationId);
  expect(bar.getByRole("button", { name: "Ouvrir un onglet" })).toBeTruthy();
  expect(bar.queryByRole("button", { name: "Aperçu" })).toBeNull();
  expect(bar.queryByText(/v3|Brouillon synchronisé|Publication|^Enregistrer$/)).toBeNull();
  expect(bar.queryByRole("button", { name: /Historique|Exporter/ })).toBeNull();
  fireEvent.mouseDown(button(/Chapitre 1 ·/), { button: 0 });
  expect(await ui.findByRole("menuitem", { name: "Historique des versions" })).toBeTruthy();
  expect(ui.queryByRole("menuitem", { name: "Enregistrer maintenant" })).toBeNull();
  fireEvent.click(ui.getByRole("menuitem", { name: "Exporter" }));
  const dialog = within(await ui.findByRole("dialog"));
  for (const format of [/Image PNG/, /Image JPEG/, /Document PDF/]) {
    expect(dialog.getByRole("button", { name: format })).toBeTruthy();
  }
});

test("une retouche remplace immédiatement la lecture par la mise à jour et propose un enregistrement manuel", async () => {
  const { ui, button } = await openChapter();
  const cloud = await import("@/lib/comic/cloud");
  const upload = spyOn(cloud, "saveComicDraft").mockResolvedValue({ ...chapter, revision: 2 });
  const publish = spyOn(cloud, "publishSavedComic");
  fireEvent.click(button("Ajouter un texte"));
  expect(button("Publier les modifications")).toBeTruthy();
  expect(ui.queryByRole("link", { name: "Voir en ligne" })).toBeNull();
  fireEvent.mouseDown(button(/Chapitre 1 ·/), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Enregistrer maintenant" }));
  await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
  expect(await ui.findByText("Enregistré · Modifications non publiées")).toBeTruthy();
  expect(button("Publier les modifications")).toBeTruthy();
  expect(publish).not.toHaveBeenCalled();
});

test("le premier enregistrement permet de réessayer après une erreur puis laisse place à Publier", async () => {
  const cloud = await import("@/lib/comic/cloud");
  const upload = spyOn(cloud, "saveComicDraft").mockRejectedValueOnce(new TypeError("offline")).mockResolvedValue(project);
  const publish = spyOn(cloud, "publishSavedComic");
  const { ui, button } = await mount(project);
  expect(await ui.findByText("Enregistré sur cet appareil")).toBeTruthy();
  expect(upload).not.toHaveBeenCalled();
  fireEvent.click(button("Enregistrer sur mon compte"));
  expect(await ui.findByText("Enregistré sur cet appareil uniquement")).toBeTruthy();
  fireEvent.click(button("Réessayer"));
  expect(await ui.findByText("Brouillon privé enregistré")).toBeTruthy();
  expect(button("Publier")).toBeTruthy();
  expect(upload).toHaveBeenCalledTimes(2);
  expect(publish).not.toHaveBeenCalled();
});

test("l’enregistrement sur le compte d’un invité passe par la connexion", async () => {
  const { ui } = await mount();
  const link = await ui.findByRole("link", { name: "Enregistrer sur mon compte" });
  expect(link.getAttribute("href")).toContain("/sign-in");
  expect(ui.queryByRole("button", { name: "Publier" })).toBeNull();
});

test("les commandes du chapitre restent accessibles pendant le chargement de la série", async () => {
  await mockSeries();
  const { button, ui } = await mount(chapter, url, chapter.title, {
    series, chapters: [chapter], queries: { "comicSeries:studioChapters": delayedPage() },
  });
  fireEvent.mouseDown(button(/Chapitre 1 ·/), { button: 0 });
  expect(await ui.findByRole("menuitem", { name: "Historique des versions" })).toBeTruthy();
  expect(ui.getByRole("menuitem", { name: "Exporter" })).toBeTruthy();
});

test("une modification locale en conflit ne peut ni écraser ni publier la copie du compte", async () => {
  const local = {
    draftKey: chapter.draftKey, comic: { title: chapter.title, pages: [newPage("Locale")] },
    cloud: { projectId: chapter._id, ownerId: chapter.ownerId, revision: 1, clean: false },
  };
  await writeDraft("cloud:" + chapter._id, local);
  const { ui } = await openChapter({ ...chapter, revision: 2 });
  expect(await ui.findByText("Brouillon plus récent sur le compte")).toBeTruthy();
  expect(ui.getByRole("button", { name: "Enregistrer une copie" })).toBeTruthy();
  expect(ui.queryByRole("button", { name: /Publier|Actualiser/ })).toBeNull();
  expect((await readDraft("cloud:" + chapter._id)).comic.pages[0].name).toBe("Locale");
});

test("la programmation reste accessible et les changements ultérieurs sont signalés", async () => {
  const cloud = await import("@/lib/comic/cloud");
  spyOn(cloud, "loadComicDraft").mockResolvedValue({ title: project.title, pages: [newPage("Départ")] });
  const scheduled = { ...project, revision: 2, scheduledRevision: 1, scheduledTitle: "Avant", scheduledAt: Date.now() + 60000 };
  const { ui, button } = await mount(scheduled, "/atelier?projet=" + project._id, project.title);
  expect(await ui.findByText(/Programmé le .*Brouillon modifié/)).toBeTruthy();
  fireEvent.click(button("Gérer la programmation"));
  expect(await ui.findByRole("button", { name: "Annuler la programmation" })).toBeTruthy();
});

test("un chapitre hors ligne peut être remis en ligne sans lien de lecture public", async () => {
  const { ui, button } = await openChapter({ ...chapter, publicationIsPrivate: true });
  expect(await ui.findByText("Enregistré · Hors ligne")).toBeTruthy();
  expect(ui.queryByRole("link", { name: "Voir en ligne" })).toBeNull();
  fireEvent.click(button("Remettre en ligne"));
  expect(await ui.findByRole("button", { name: "Remettre la v3 en ligne" })).toBeTruthy();
});
