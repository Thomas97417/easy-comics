import { expect, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import { draftStorageKey, writeDraft } from "@/lib/comic/storage";
import { mount, project, queryResult, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openView, setStudioWidth, viewTabs } from "./view-test-utils";

setupProjectTabs();

test("le dernier onglet reste ouvert et le menu réutilise les vues dans leur ordre d’ouverture", async () => {
  const { ui, button } = await mount();
  expect(viewTabs(ui)).toEqual(["canvas"]);
  expect(ui.queryByRole("button", { name: /Fermer l’onglet/ })).toBeNull();
  fireEvent.keyDown(button("Planches"), { key: "Delete" });
  expect(viewTabs(ui)).toEqual(["canvas"]);
  fireEvent.mouseDown(button("Ouvrir un onglet"), { button: 0 });
  const menu = within(await ui.findByRole("menu"));
  expect(menu.queryByRole("menuitem", { name: /Fermer l’onglet/ })).toBeNull();
  fireEvent.click(menu.getByRole("menuitem", { name: "Trame" }));
  fireEvent.click(button("Créer une conversation"));
  expect(viewTabs(ui)).toEqual(["canvas", "script", "chat"]);
  await openView(ui, "Trame");
  expect(button("Trame").getAttribute("aria-pressed")).toBe("true");
  expect(viewTabs(ui)).toEqual(["canvas", "script", "chat"]);
  fireEvent.keyDown(button("Agent IA"), { key: "Delete" });
  expect(viewTabs(ui)).toEqual(["canvas", "script"]);
  fireEvent.click(button("Créer une conversation"));
  fireEvent.mouseDown(button("Ouvrir un onglet"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Fermer l’onglet Agent IA" }));
  expect(viewTabs(ui)).toEqual(["canvas", "script"]);
  expect(button("Trame").getAttribute("aria-pressed")).toBe("true");
});

test("les ouvertures, fermetures et la vue active survivent au rechargement pour chaque projet et chaque compte", async () => {
  const first = await mount();
  await openView(first.ui, "Trame");
  fireEvent.click(first.button("Nouveau projet"));
  const creation = within(await first.ui.findByRole("main", { name: "Nouveau projet" }));
  fireEvent.click(creation.getByRole("button", { name: "Webtoon" }));
  fireEvent.click(creation.getByRole("button", { name: "Webtoon vierge" }));
  await first.selected("Sans titre");
  expect(viewTabs(first.ui)).toEqual(["canvas"]);
  await openView(first.ui, "Aperçu");
  fireEvent.click(first.button("Fermer l’onglet Planches"));
  expect(viewTabs(first.ui)).toEqual(["preview"]);
  const url = first.router.state.location.href;
  first.ui.unmount();

  const reopened = await mount(undefined, url, "Sans titre");
  await reopened.ui.findByRole("dialog", { name: "Aperçu de Sans titre" });
  expect(viewTabs(reopened.ui)).toEqual(["preview"]);
  fireEvent.click(reopened.ui.getByRole("tab", { name: "L’orage" }));
  await reopened.ui.findByRole("dialog", { name: "Trame" });
  expect(viewTabs(reopened.ui)).toEqual(["canvas", "script"]);
  expect(reopened.button("Trame").getAttribute("aria-pressed")).toBe("true");
  reopened.ui.unmount();

  const account = await mount(project, url, "Sans titre");
  expect(viewTabs(account.ui)).toEqual(["canvas"]);
});

test("un lien de conversation ouvre l’agent et ne le réimpose pas après la fermeture du fil", async () => {
  const draftKey = crypto.randomUUID();
  await writeDraft(draftStorageKey(draftKey), { draftKey, comic: { title: "L’île", pages: [newPage("La plage")] } });
  const conversation = crypto.randomUUID();
  const options = { queries: { "comicProjects:getMineByDraft": queryResult(null) } };
  const url = "/atelier?brouillon=" + draftKey + "&conversation=" + conversation;
  const { ui, router, button } = await mount(project, url, "L’île", options);
  expect(viewTabs(ui)).toEqual(["chat"]);
  await openView(ui, "Planches");
  await waitFor(() => expect(router.state.location.search.conversation).toBeUndefined());
  fireEvent.click(button("Fermer l’onglet Agent IA"));
  expect(viewTabs(ui)).toEqual(["canvas"]);

  await act(async () => router.navigate({ to: "/atelier", search: { brouillon: draftKey, conversation } }));
  expect(viewTabs(ui)).toEqual(["canvas", "chat"]);
  expect(button("Agent IA").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Fermer l’onglet Agent IA"));
  await waitFor(() => expect(router.state.location.search.conversation).toBeUndefined());
  ui.unmount();
  const restored = await mount(project, "/atelier", "L’île", options);
  await restored.ui.findByRole("main", { name: "Canevas" });
  expect(viewTabs(restored.ui)).toEqual(["canvas"]);
});

test("l’aperçu revient à Trame et Terminer ouvre les planches à côté de la conversation", async () => {
  setStudioWidth();
  const { ui, button } = await mount(undefined, "/atelier?nouveau=true", null);
  fireEvent.click(button("Écrire dans Trame"));
  await ui.findByRole("dialog", { name: "Trame" });
  await openView(ui, "Aperçu");
  fireEvent.click(button("Retour à l’atelier"));
  expect(button("Trame").getAttribute("aria-pressed")).toBe("true");
  expect(viewTabs(ui)).toEqual(["script", "preview"]);
  fireEvent.click(button("Fermer l’onglet Aperçu"));
  fireEvent.click(button("Scinder la vue"));
  expect(viewTabs(ui)).toEqual(["chat", "script"]);
  fireEvent.click(button("Terminer"));
  expect(viewTabs(ui)).toEqual(["chat", "script", "canvas"]);
  expect(button("Planches").getAttribute("aria-pressed")).toBe("true");
  expect(button("Agent IA").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Fermer l’onglet Agent IA"));
  expect(ui.queryByRole("separator", { name: "Redimensionner les vues" })).toBeNull();
  expect(viewTabs(ui)).toEqual(["script", "canvas"]);
  expect(button("Planches").getAttribute("aria-pressed")).toBe("true");
});

test("le rechargement restitue les deux vues et fermer le volet droit laisse le dernier onglet ouvert", async () => {
  setStudioWidth();
  const first = await mount();
  fireEvent.click(first.button("Scinder la vue"));
  first.ui.unmount();

  const { ui, button } = await mount();
  await ui.findByRole("separator", { name: "Redimensionner les vues" });
  expect(viewTabs(ui)).toEqual(["chat", "canvas"]);
  expect(button("Planches").getAttribute("aria-pressed")).toBe("true");
  expect(button("Agent IA").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Fermer l’onglet Planches"));
  expect(viewTabs(ui)).toEqual(["chat"]);
  expect(ui.queryByRole("button", { name: /Fermer l’onglet/ })).toBeNull();
  expect(ui.queryByRole("separator", { name: "Redimensionner les vues" })).toBeNull();
});
