import { expect, spyOn, test } from "bun:test";
import { act, waitFor } from "@testing-library/react/pure";
import { delayedPage, project, setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";
import { mount, saveLocal } from "@/components/comics/creations/creation-test-utils";
import { sampleComic } from "@/lib/comic/sample";
import * as storage from "@/lib/comic/storage";

setupProjectDom();

function projectLinks(ui) {
  return ui.getAllByRole("link", { name: /Reprendre dans l’atelier/ }).map(link => link.getAttribute("href"));
}

test("les créations récentes de l’invité suivent les sauvegardes sans requête privée", async () => {
  const draftKey = await saveLocal("Le phare");
  await storage.writeDraft(storage.currentDraftKey, { draftKey: crypto.randomUUID(), comic: sampleComic });
  const { ui, watch } = await mount([], [], {}, { home: true, guest: true });
  await ui.findByText("Le phare");
  expect(projectLinks(ui)).toEqual(["/atelier?brouillon=" + draftKey]);
  expect(ui.getByText("Sur cet appareil")).toBeTruthy();
  expect(ui.getByRole("link", { name: "Voir toutes mes créations" }).getAttribute("href")).toBe("/mes-creations");
  await act(async () => { await saveLocal("Le port", { draftKey }); });
  expect(projectLinks(ui)).toHaveLength(1);
  expect(ui.getByText("Le port")).toBeTruthy();
  await act(async () => {
    await saveLocal("Le port", { draftKey, cloud: { ownerId: "a", projectId: "p", revision: 1, clean: true } });
  });
  await waitFor(() => expect(ui.container.children).toHaveLength(0));
  expect(watch).not.toHaveBeenCalled();
});

test("l’accueil ne montre que les trois projets actifs les plus récents, toutes sources confondues", async () => {
  const id = await saveLocal("Le phare");
  const now = Date.now();
  const first = delayedPage(), next = delayedPage();
  first.resolve([
    { ...project, updatedAt: now + 30, _id: "a", folder: "archive" },
    { ...project, updatedAt: now + 20, _id: "b", folder: "trash" },
    { ...project, updatedAt: now + 10 },
  ], "next");
  const { ui } = await mount([], [], { "comicProjects:studioList": first, "comicProjects:studioList:next": next }, { home: true });
  await ui.findByText("Le phare");
  await waitFor(() => expect(next.listeners.size).toBeGreaterThan(0));
  await act(async () => next.resolve([
    { ...project, updatedAt: 4, title: "Lune", _id: "lune" },
    { ...project, updatedAt: 3, title: "Ancien", _id: "ancien" },
  ]));
  await ui.findByText("Lune");
  expect(projectLinks(ui)).toEqual(["/atelier?projet=cloud-id", "/atelier?brouillon=" + id, "/atelier?projet=lune"]);
  expect(ui.getAllByText("Sur mon compte")).toHaveLength(2);
  expect(ui.queryByText("Ancien")).toBeNull();
});

test("la reprise sur le compte ne dépend pas du stockage local et ne télécharge pas les archives", async () => {
  spyOn(storage, "listLocalDrafts").mockRejectedValue(new Error("Stockage bloqué"));
  const download = spyOn(await import("@/lib/comic/cloud"), "loadComicDraft");
  const { ui } = await mount([project], [], {}, { home: true });
  await ui.findByText(project.title);
  await waitFor(() => expect(ui.container.querySelector('[data-slot="skeleton"]')).toBeNull());
  expect(projectLinks(ui)).toEqual(["/atelier?projet=cloud-id"]);
  expect(download).not.toHaveBeenCalled();
});
