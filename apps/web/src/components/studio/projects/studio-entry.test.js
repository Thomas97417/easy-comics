import { expect, spyOn, test } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import { sampleWebtoon } from "@/lib/comic/sample";
import { currentDraftKey, draftStorageKey, listLocalDrafts, readDraft, writeDraft } from "@/lib/comic/storage";
import { readStudioSession, studioSessionKey } from "@/lib/comic/studio-session";
import { mount, project, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs({ withDraft: false });

async function save(title, current = false) {
  const draftKey = crypto.randomUUID();
  await writeDraft(current ? currentDraftKey : draftStorageKey(draftKey), {
    draftKey, comic: { title, pages: [newPage("Ouverture"), newPage("Final")] },
  });
  return draftKey;
}

const start = "/atelier?nouveau=true";
const creation = ui => ui.findByRole("main", { name: "Nouveau projet" });

test("une première visite laisse les projets vides et donne accès au sélecteur et aux exemples", async () => {
  const { ui, button, selected } = await mount(undefined, "/atelier", null);
  expect(ui.getByRole("heading", { name: "Nouveau projet" })).toBeTruthy();
  expect(ui.queryByRole("tab")).toBeNull();
  expect(ui.queryByRole("dialog")).toBeNull();
  expect(ui.queryByRole("button", { name: "Nouvelle conversation" })).toBeNull();
  expect(ui.queryByRole("main", { name: "Canevas" })).toBeNull();
  fireEvent.click(button("Ouvrir un projet"));
  const picker = within(await ui.findByRole("dialog", { name: "Ouvrir un projet" }));
  expect(picker.getByText("Aucun projet enregistré.")).toBeTruthy();
  expect(await listLocalDrafts()).toHaveLength(0);
  fireEvent.click(picker.getByRole("button", { name: "Ouvrir un exemple" }));
  fireEvent.click(await ui.findByRole("button", { name: "Ouvrir l’exemple" }));
  await selected("La Cité d’Apex");
  expect(await readDraft(currentDraftKey)).toBeUndefined();
  expect(ui.getAllByRole("tab")).toHaveLength(1);
});

test("une création explicite garde le dernier onglet en mémoire sans monter ni réécrire son éditeur", async () => {
  const draftKey = await save("Phare");
  const original = await mount(undefined, "/atelier?brouillon=" + draftKey, "Phare");
  await waitFor(() => expect(original.button("Fermer Phare").disabled).toBe(false));
  original.ui.unmount();
  const key = draftStorageKey(draftKey);
  const before = await readDraft(key);
  const view = await mount(undefined, start, null);
  expect(view.ui.getByRole("tab", { name: "Phare", selected: false })).toBeTruthy();
  expect(view.ui.container.querySelector(".studio-layout")).toBeNull();
  fireEvent.click(view.button("Webtoon"));
  const session = readStudioSession(studioSessionKey());
  expect(session.active.id).toBe(key);
  expect(session.tabs).toHaveLength(1);
  expect(window.localStorage.getItem(studioSessionKey())).not.toContain("nouveau");
  expect((await readDraft(key)).updatedAt).toBe(before.updatedAt);
  expect(await listLocalDrafts()).toHaveLength(1);
  view.ui.unmount();
  const back = await mount(undefined, "/atelier", "Phare");
  expect(back.router.state.location.search.brouillon).toBe(draftKey);
});

test("reprendre depuis la création préserve la sélection, les calques et l’historique de l’onglet", async () => {
  await save("L’orage", true);
  const { ui, selected, button, router } = await mount();
  fireEvent.click(button(/Final.*calque/));
  fireEvent.click(button("Ajouter un texte"));
  fireEvent.click(button("Nouveau projet"));
  await creation(ui);
  expect(router.state.location.href).toBe(start);
  expect(ui.queryByRole("tab", { selected: true })).toBeNull();
  expect(ui.queryByRole("main", { name: "Canevas" })).toBeNull();
  fireEvent.click(button("Reprendre L’orage"));
  await selected("L’orage");
  expect(ui.getByRole("img", { name: "Planche Final" })).toBeTruthy();
  expect(button("Annuler").disabled).toBe(false);
  expect((await readDraft(currentDraftKey)).comic.pages[1].layers).toHaveLength(1);
  expect(await listLocalDrafts()).toHaveLength(1);
});

test("on peut ouvrir un projet du compte depuis la création sans ouvrir de brouillon intermédiaire", async () => {
  const cloud = await import("@/lib/comic/cloud");
  const download = spyOn(cloud, "loadComicDraft").mockResolvedValue({ title: project.title, pages: [newPage("La plage")] });
  const app = await mount(project, start, null);
  expect(download).not.toHaveBeenCalled();
  fireEvent.click(app.button("Ouvrir un projet"));
  const picker = within(await app.ui.findByRole("dialog"));
  const row = await picker.findByRole("button", { name: /Le rivage/ });
  expect(row.textContent).not.toContain("Actif");
  fireEvent.click(row);
  await app.selected(project.title);
  expect(app.router.state.location.search.projet).toBe(project._id);
  expect(app.ui.getAllByRole("tab")).toHaveLength(1);
  expect(await readDraft(currentDraftKey)).toBeUndefined();
});

test("fermer le dernier projet revient à la création et garde le brouillon dans les récents", async () => {
  await save("L’orage", true);
  const app = await mount();
  await waitFor(() => expect(app.button("Fermer L’orage").disabled).toBe(false));
  fireEvent.click(app.button("Fermer L’orage"));
  await creation(app.ui);
  await waitFor(() => expect(app.ui.queryByRole("tab")).toBeNull());
  expect(await listLocalDrafts()).toHaveLength(1);
  app.ui.unmount();
  const back = await mount(undefined, "/atelier", null);
  fireEvent.click(await back.ui.findByRole("button", { name: "L’orage" }));
  await back.selected("L’orage");
});

test("les liens directs ont priorité sur le paramètre de création", async () => {
  const draftKey = await save("Le signal");
  const url = "/atelier?brouillon=" + draftKey;
  const app = await mount(undefined, url + "&nouveau=true", "Le signal");
  expect(app.ui.queryByRole("main", { name: "Nouveau projet" })).toBeNull();
  expect(app.ui.getAllByRole("tab")).toHaveLength(1);
  expect(await listLocalDrafts()).toHaveLength(1);
});

test("le raccourci vers le brouillon local retrouve un projet créé dans l’atelier sans brouillon historique", async () => {
  const draftKey = await save("Dernier essai");
  const app = await mount(project, "/atelier?local=true", "Dernier essai");
  expect(app.router.state.location.search.brouillon).toBe(draftKey);
  expect(await readDraft(currentDraftKey)).toBeUndefined();
});

test("le sélecteur conserve l’exemple webtoon complet indépendamment du raccourci de création", async () => {
  const app = await mount(undefined, start, null);
  fireEvent.click(app.button("Ouvrir un projet"));
  const picker = within(await app.ui.findByRole("dialog", { name: "Ouvrir un projet" }));
  fireEvent.click(picker.getByRole("button", { name: "Ouvrir un exemple" }));
  const samples = within(await app.ui.findByRole("dialog", { name: "Ouvrir un exemple" }));
  fireEvent.click(samples.getByRole("radio", { name: /Webtoon/ }));
  fireEvent.click(samples.getByRole("button", { name: "Ouvrir l’exemple" }));
  await app.selected(sampleWebtoon.title);
  const key = draftStorageKey(app.router.state.location.search.brouillon);
  await waitFor(async () => expect((await readDraft(key))?.comic.pages).toEqual(sampleWebtoon.pages));
  expect(await listLocalDrafts()).toHaveLength(1);
  expect(await readDraft(currentDraftKey)).toBeUndefined();
});

test("sur téléphone, l’accès aux projets et le retour à la création restent dans l’atelier", async () => {
  window.matchMedia = media => ({
    matches: media === "(max-width: 991px)", media, addEventListener() {}, removeEventListener() {},
  });
  const app = await mount(undefined, start, null);
  expect(app.ui.queryByRole("complementary")).toBeNull();
  fireEvent.click(app.button("Afficher les projets"));
  await app.ui.findByRole("dialog", { name: "Navigation de l’atelier" });
  fireEvent.click(app.button("Masquer les projets"));
  await waitFor(() => expect(app.ui.queryByRole("dialog")).toBeNull());
  fireEvent.click(app.button("Page blanche"));
  await app.ui.findByRole("main", { name: "Canevas" });
  fireEvent.click(app.button("Afficher les projets"));
  await app.selected("Sans titre");
  fireEvent.click(app.button("Nouveau projet"));
  await creation(app.ui);
  expect(app.ui.queryByRole("dialog")).toBeNull();
  expect(app.button("Reprendre Sans titre")).toBeTruthy();
  expect(await listLocalDrafts()).toHaveLength(1);
});
