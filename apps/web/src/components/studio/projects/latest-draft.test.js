import { expect, spyOn, test } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import { currentDraftKey, draftStorageKey, listLocalDrafts, readDraft, writeDraft } from "@/lib/comic/storage";
import { mount, project, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

const saved = { ...project, revision: 2, updatedAt: Date.now() };
const localKey = "cloud:" + project._id;
const link = "Voir le dernier brouillon";

async function openConflict(clean = false) {
  const cloud = await import("@/lib/comic/cloud");
  const download = spyOn(cloud, "loadComicDraft").mockResolvedValue({ title: saved.title, pages: [newPage("Sur le compte")] });
  const upload = spyOn(cloud, "saveComicDraft");
  await writeDraft(clean ? currentDraftKey : localKey, {
    draftKey: project.draftKey, comic: { title: "Ma version", pages: [newPage("Locale")] },
    cloud: { projectId: project._id, ownerId: project.ownerId, revision: 1, clean },
  });
  const studio = await mount(saved, clean ? "/atelier" : "/atelier?projet=" + project._id, "Ma version");
  return { ...studio, download, upload };
}

test("consulter puis fermer le dernier brouillon laisse les retouches intactes", async () => {
  const { ui, button, download, upload } = await openConflict();
  expect(download).not.toHaveBeenCalled();
  fireEvent.click(button(link));
  const dialog = within(await ui.findByRole("dialog", { name: "Dernier brouillon du compte" }));
  expect(await dialog.findByRole("img", { name: "Aperçu · Sur le compte" })).toBeTruthy();
  fireEvent.click(dialog.getByRole("button", { name: "Annuler" }));
  await waitFor(() => expect(ui.queryByRole("dialog")).toBeNull());
  expect(button(link)).toBeTruthy();
  expect((await readDraft(localKey)).comic.pages[0].name).toBe("Locale");
  expect((await listLocalDrafts()).map(draft => draft.title)).toEqual(["L’orage"]);
  expect(upload).not.toHaveBeenCalled();
});

test("ouvrir la version prévisualisée préserve une sauvegarde indépendante et synchronise le projet", async () => {
  const { ui, button, download, upload, selected } = await openConflict();
  fireEvent.click(button(link));
  const open = await ui.findByRole("button", { name: "Ouvrir dans l’atelier" });
  const downloads = download.mock.calls.length;
  fireEvent.click(open);
  await selected(saved.title);
  expect(ui.queryByRole("dialog")).toBeNull();
  expect(ui.queryByRole("button", { name: link })).toBeNull();
  await waitFor(async () => expect((await readDraft(localKey)).cloud).toMatchObject({ clean: true, revision: 2 }));
  expect((await readDraft(localKey)).comic.pages[0].name).toBe("Sur le compte");
  const backup = (await listLocalDrafts()).find(item => item.title === "Ma version · Sauvegarde");
  const copy = await readDraft(draftStorageKey(backup.draftId));
  expect(copy.comic.pages[0].name).toBe("Locale");
  expect(copy.cloud).toBeUndefined();
  expect(download).toHaveBeenCalledTimes(downloads);
  expect(upload).not.toHaveBeenCalled();

  fireEvent.click(button("Ouvrir un projet"));
  const picker = within(await ui.findByRole("dialog"));
  fireEvent.click(picker.getByRole("button", { name: "Brouillons" }));
  fireEvent.click(picker.getByRole("button", { name: /Ma version · Sauvegarde/ }));
  await selected("Ma version · Sauvegarde");
  expect(ui.getByRole("img", { name: "Planche Locale" })).toBeTruthy();
});

test("en cas d’échec du chargement, l’aperçu permet de réessayer avant toute ouverture", async () => {
  const { ui, button, download } = await openConflict();
  download.mockRejectedValue(new TypeError("offline"));
  fireEvent.click(button(link));
  const dialog = within(await ui.findByRole("dialog"));
  expect(await dialog.findByRole("alert")).toBeTruthy();
  expect(dialog.queryByRole("button", { name: "Ouvrir dans l’atelier" })).toBeNull();
  download.mockResolvedValue({ title: saved.title, pages: [newPage("Compte")] });
  fireEvent.click(dialog.getByRole("button", { name: "Réessayer" }));
  expect(await dialog.findByRole("img", { name: "Aperçu · Compte" })).toBeTruthy();
  expect((await readDraft(localKey)).comic.pages[0].name).toBe("Locale");
});

test("un échec de sauvegarde sur l’appareil empêche le remplacement", async () => {
  const { ui, button } = await openConflict();
  const backup = spyOn(await import("@/lib/comic/storage"), "saveLocalBackup").mockRejectedValue(new Error("quota"));
  fireEvent.click(button(link));
  fireEvent.click(await ui.findByRole("button", { name: "Ouvrir dans l’atelier" }));
  await waitFor(() => expect(backup).toHaveBeenCalledTimes(1));
  expect(ui.getByRole("dialog")).toBeTruthy();
  expect((await readDraft(localKey)).cloud).toMatchObject({ clean: false, revision: 1 });
});

test("sans retouche, le lien et l’actualisation directe restent disponibles sans copie superflue", async () => {
  const { button, selected } = await openConflict(true);
  expect(button(link)).toBeTruthy();
  fireEvent.click(button("Actualiser le brouillon"));
  await selected(saved.title);
  expect(await listLocalDrafts()).toEqual([]);
});

test("un conflit au premier enregistrement retrouve le projet du compte par sa clé de brouillon", async () => {
  const cloud = await import("@/lib/comic/cloud");
  spyOn(cloud, "saveComicDraft").mockRejectedValue(new cloud.ComicRequestError("Conflit", 409));
  spyOn(cloud, "loadComicDraft").mockResolvedValue({ title: saved.title, pages: [newPage("Compte")] });
  const { draftKey } = await readDraft(currentDraftKey);
  const queries = { "comicProjects:getMineByDraft": { onUpdate: () => () => {}, localQueryResult: () => saved._id } };
  const { ui, button, selected } = await mount({ ...saved, draftKey }, "/atelier", "L’orage", { queries });
  expect(ui.queryByRole("button", { name: link })).toBeNull();
  fireEvent.click(button("Enregistrer sur mon compte"));
  fireEvent.click(await ui.findByRole("button", { name: link }));
  fireEvent.click(await ui.findByRole("button", { name: "Ouvrir dans l’atelier" }));
  await selected(saved.title);
  await waitFor(async () => expect((await readDraft(currentDraftKey)).cloud).toMatchObject({
    projectId: saved._id, revision: 2, clean: true,
  }));
});
