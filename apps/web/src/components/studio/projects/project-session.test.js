import { expect, spyOn, test } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import { sampleComic } from "@/lib/comic/sample";
import { currentDraftKey, draftStorageKey, readDraft, writeDraft } from "@/lib/comic/storage";
import { studioSessionKey } from "@/lib/comic/studio-session";
import { mount, project, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

function titles(ui) {
  return ui.getAllByRole("tab").map((tab) => tab.title);
}

test("un projet issu de La Cité d’Apex s’ouvre et se rouvre sans présélectionner la bulle Dialogue", async () => {
  const cloud = await import("@/lib/comic/cloud");
  spyOn(cloud, "loadComicDraft").mockResolvedValue({ ...sampleComic, title: project.title });
  async function open() {
    const { ui } = await mount(project, "/atelier?projet=" + project._id, project.title);
    const layers = within(await ui.findByRole("list", { name: "Calques" }));
    return { ui, dialogue: layers.getByRole("button", { name: "Dialogue" }) };
  }
  const first = await open();
  expect(first.dialogue.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(first.dialogue);
  expect(first.dialogue.getAttribute("aria-pressed")).toBe("true");
  first.ui.unmount();

  const reopened = await open();
  expect(reopened.dialogue.getAttribute("aria-pressed")).toBe("false");
});

test("un rechargement puis un retour à l’atelier retrouvent les onglets dans l’ordre et le dernier projet actif", async () => {
  const cloud = await import("@/lib/comic/cloud");
  spyOn(cloud, "loadComicDraft").mockResolvedValue({ title: project.title, pages: [newPage("Départ")] });
  const first = await mount(project);
  await first.choose(/Le rivage/);
  await first.selected(project.title);
  fireEvent.click(first.button("Nouveau projet"));
  fireEvent.click(await first.ui.findByRole("button", { name: "Créer le projet" }));
  await first.selected("Sans titre");
  await waitFor(() => expect(first.button("Fermer Sans titre").disabled).toBe(false));
  const draftUrl = first.router.state.location.href;
  first.ui.unmount();

  const reload = await mount(project, draftUrl, "Sans titre");
  expect(titles(reload.ui)).toEqual(["L’orage", "Le rivage", "Sans titre"]);
  expect(reload.ui.container.querySelectorAll(".studio-layout")).toHaveLength(1);
  fireEvent.click(reload.ui.getByRole("tab", { name: project.title }));
  await reload.ui.findByRole("button", { name: "Projet · Le rivage" });
  reload.ui.unmount();

  const back = await mount(project, "/atelier", project.title);
  await waitFor(() => expect(back.router.state.location.search.projet).toBe(project._id));
  expect(titles(back.ui)).toEqual(["L’orage", "Le rivage", "Sans titre"]);
  fireEvent.click(back.button("Fermer L’orage"));
  await waitFor(() => expect(titles(back.ui)).toEqual(["Le rivage", "Sans titre"]));
  back.ui.unmount();

  const again = await mount(project, "/atelier", project.title);
  expect(titles(again.ui)).toEqual(["Le rivage", "Sans titre"]);
  expect(window.localStorage.getItem(studioSessionKey(project.ownerId))).not.toContain("Départ");
});

test("les liens directs ont priorité et le retour au brouillon par défaut reste possible", async () => {
  const draftKey = crypto.randomUUID();
  await writeDraft(draftStorageKey(draftKey), { draftKey, comic: { title: "Lune", pages: [newPage("Page 1")] } });
  const first = await mount();
  await first.choose(/Lune/);
  await first.selected("Lune");
  first.ui.unmount();

  const restored = await mount(undefined, "/atelier", "Lune");
  await waitFor(() => expect(restored.router.state.location.search.brouillon).toBe(draftKey));
  fireEvent.click(restored.ui.getByRole("tab", { name: "L’orage" }));
  await restored.selected("L’orage");
  expect(restored.router.state.location.search.brouillon).toBeUndefined();
  restored.ui.unmount();

  const direct = await mount(undefined, `/atelier?brouillon=${draftKey}`, "Lune");
  expect(titles(direct.ui)).toEqual(["L’orage", "Lune"]);
  direct.ui.unmount();

  const local = await mount(undefined, "/atelier?local=true");
  expect(titles(local.ui)).toEqual(["L’orage", "Lune"]);
});

test("le mode invité et les comptes disposent chacun de leurs propres onglets", async () => {
  const cloud = await import("@/lib/comic/cloud");
  spyOn(cloud, "loadComicDraft").mockResolvedValue({ title: project.title, pages: [newPage("Départ")] });
  const first = await mount(project);
  await first.choose(/Le rivage/);
  await first.selected(project.title);
  first.ui.unmount();
  const guest = await mount();
  expect(titles(guest.ui)).toEqual(["L’orage"]);
  guest.ui.unmount();
  const other = await mount({ ...project, ownerId: "autre" });
  expect(titles(other.ui)).toEqual(["L’orage"]);
  other.ui.unmount();
  const back = await mount(project, "/atelier", project.title);
  expect(titles(back.ui)).toEqual(["L’orage", "Le rivage"]);
});

test("le stockage des onglets corrompu ou bloqué n’empêche pas d’ouvrir un projet", async () => {
  window.localStorage.setItem(studioSessionKey(), "{");
  const first = await mount();
  expect(titles(first.ui)).toEqual(["L’orage"]);
  first.ui.unmount();
  Object.defineProperty(window, "localStorage", { get() { throw new Error("Stockage bloqué"); } });
  const second = await mount();
  fireEvent.click(second.button("Nouveau projet"));
  fireEvent.click(await second.ui.findByRole("button", { name: "Créer le projet" }));
  await second.selected("Sans titre");
  expect(titles(second.ui)).toEqual(["L’orage", "Sans titre"]);
});

test("Mes créations rouvre le brouillon de l’invité après connexion, même avec la démo dans l’atelier", async () => {
  const { mount: creations } = await import("@/components/comics/creations/creation-test-utils");
  await writeDraft(currentDraftKey, { draftKey: crypto.randomUUID(), comic: sampleComic });
  const draftId = crypto.randomUUID();
  const url = "/atelier?brouillon=" + draftId;
  const guest = await mount(undefined, url, "Sans titre");
  fireEvent.click(guest.button("Ajouter un texte"));
  await waitFor(async () => expect((await readDraft(draftStorageKey(draftId))).comic.pages[0].layers).toHaveLength(1));
  guest.ui.unmount();

  const { ui } = await creations();
  const link = await ui.findByRole("link", { name: /Ouvrir Sans titre/ });
  expect(link.getAttribute("href")).toBe(url);
  expect(ui.queryByText(sampleComic.title)).toBeNull();
  ui.unmount();
  const reopened = await mount(project, link.getAttribute("href"), "Sans titre");
  expect(reopened.button("Enregistrer sur mon compte")).toBeTruthy();
  expect((await readDraft(draftStorageKey(draftId))).comic.pages[0].layers).toHaveLength(1);
  expect((await readDraft(currentDraftKey)).comic).toEqual(sampleComic);
});
