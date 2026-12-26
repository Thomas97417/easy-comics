import { expect, test } from "bun:test";
import { act, fireEvent, within } from "@testing-library/react/pure";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { newPage } from "@/lib/comic/model";
import { draftStorageKey, writeDraft } from "@/lib/comic/storage";
import { mount, project, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

const result = (value) => ({ localQueryResult: () => value, onUpdate: () => () => {} });

test("la barre latérale ouvre un fil dans son projet et préserve les brouillons des autres fils", async () => {
  const draftKey = crypto.randomUUID();
  await writeDraft(draftStorageKey(draftKey), {
    draftKey, comic: { title: "Les îles", pages: [newPage("Le port")] },
  });
  const conversationKey = crypto.randomUUID();
  const queries = {
    "auth:getCurrentUser": result({ _id: project.ownerId }),
    "comicProjects:getMineByDraft": result(null),
    "agent/keys:connection": result({ connected: true }),
    "agent/studio:conversations": result([
      { title: "Le phare", updatedAt: 1 },
      { title: "Le départ", conversationKey, updatedAt: 2 },
    ]),
    "agent/studio:get": result({ settings: defaultOptions, cards: [] }),
    "agent/studio:messages": result({ page: [], isDone: true, continueCursor: "" }),
  };
  const { ui, router, selected, button } = await mount(project, "/atelier", "L’orage", { queries, mutation: async () => {} });
  const sidebar = within(ui.getByRole("complementary", { name: "Navigation de l’atelier" }));
  const field = () => ui.findByRole("textbox", { name: "Message à l’agent" });
  const open = async name => {
    const thread = await sidebar.findByRole("button", { name });
    await act(async () => fireEvent.click(thread));
  };
  fireEvent.mouseDown(button("Projet · L’orage"), { button: 0 });
  const menu = await ui.findByRole("menu");
  expect(within(menu).getByText("2 conversations")).toBeTruthy();
  fireEvent.keyDown(menu, { key: "Escape" });
  await open("Le phare");
  const message = await field();
  fireEvent.focusIn(message);
  fireEvent.change(message, { target: { value: "Dessine la tempête" } });
  fireEvent.keyUp(message, { key: "End" });
  await open("Le départ");
  expect((await field()).value).toBe("");
  await open("Le phare");
  expect((await field()).value).toBe("Dessine la tempête");
  fireEvent.click(await selected("L’orage"));
  expect(button("Planches").getAttribute("aria-pressed")).toBe("true");
  expect(ui.queryByRole("textbox", { name: "Message à l’agent" })).toBeNull();
  await open("Conversations · Les îles");
  fireEvent.click(sidebar.getAllByRole("button", { name: "Le départ" })[1]);
  await selected("Les îles");
  const header = within(ui.getByRole("banner"));
  await header.findByRole("button", { name: /Changer de conversation.*Le départ/ });
  expect(router.state.location.search).toMatchObject({ brouillon: draftKey, conversation: conversationKey });
  await open("Nouvelle conversation");
  await header.findByRole("button", { name: /Changer de conversation.*Nouvelle conversation/ });
  expect(router.state.location.search.conversation).toBeUndefined();
  fireEvent.click(sidebar.getAllByRole("button", { name: "Le phare" })[0]);
  await selected("L’orage");
  expect((await field()).value).toBe("Dessine la tempête");
  await open("Nouvelle conversation");
  expect((await field()).value).toBe("");
  expect(button("Reprendre le brouillon de conversation").getAttribute("aria-current")).toBe("true");
});

test("les raccourcis d’un autre projet ciblent son menu et sa nouvelle conversation", async () => {
  const { ui, button, selected } = await mount();
  const bar = within(ui.getByRole("banner"));
  const sidebar = within(ui.getByRole("complementary", { name: "Navigation de l’atelier" }));
  expect(bar.queryByRole("button", { name: "Projet · L’orage" })).toBeNull();
  expect(sidebar.getByRole("button", { name: "Projet · L’orage" })).toBeTruthy();
  fireEvent.click(button("Nouveau projet"));
  fireEvent.click(await ui.findByRole("button", { name: "Créer le projet" }));
  await selected("Sans titre");

  fireEvent.click(button("Options du projet · L’orage"));
  const menu = within(await ui.findByRole("menu"));
  expect(menu.getByText("L’orage")).toBeTruthy();
  fireEvent.click(menu.getByRole("menuitem", { name: "Renommer le projet" }));
  const dialog = within(await ui.findByRole("dialog", { name: "Renommer le projet" }));
  expect(dialog.getByRole("textbox").value).toBe("L’orage");
  fireEvent.click(dialog.getByRole("button", { name: "Annuler" }));
  await selected("L’orage");

  fireEvent.click(button("Nouvelle conversation · Sans titre"));
  await selected("Sans titre");
  await ui.findByText("Une idée pour la suite ?");
  expect(button("Agent IA").getAttribute("aria-pressed")).toBe("true");
});

test("fermer puis rouvrir un onglet garde l’historique des vues et le projet actif", async () => {
  const { ui, button, selected } = await mount();
  const project = await selected("L’orage");
  expect(button("Vue précédente").disabled).toBe(true);
  fireEvent.click(button("Trame"));
  fireEvent.click(button("Vue précédente"));
  expect(button("Planches").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Vue suivante"));
  expect(button("Trame").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Fermer l’onglet Trame"));
  const bar = within(ui.getByRole("group", { name: "Vues du projet" }));
  expect(bar.queryByRole("button", { name: "Trame" })).toBeNull();
  fireEvent.mouseDown(button("Ouvrir un onglet"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Trame" }));
  expect(button("Trame").getAttribute("aria-pressed")).toBe("true");
  fireEvent.keyDown(button("Trame"), { key: "Delete" });
  expect(bar.queryByRole("button", { name: "Trame" })).toBeNull();
  expect(await selected("L’orage")).toBe(project);
  fireEvent.click(button("Vue précédente"));
  expect(button("Trame").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Planches"));
  expect(button("Vue suivante").disabled).toBe(true);
});

function enableSplit() {
  Object.defineProperty(window.HTMLElement.prototype, "clientWidth", {
    configurable: true, get() { return this.firstElementChild?.hasAttribute("data-view") ? 1100 : 0; },
  });
}

test("le bandeau suit la séparation et la vue complète restitue la paire et ses dimensions", async () => {
  enableSplit();
  const { ui, button } = await mount();
  const bar = ui.getByRole("group", { name: "Vues du projet" });
  fireEvent.click(button("Scinder la vue"));
  const separator = () => ui.getByRole("separator", { name: "Redimensionner les vues" });
  fireEvent.keyDown(separator(), { key: "ArrowLeft" });
  const width = separator().getAttribute("aria-valuenow");
  expect(bar.style.gridTemplateColumns).toStartWith(width + "px 1px");
  fireEvent.click(button("Trame"));
  fireEvent.click(button("Agrandir la vue de droite"));
  expect(bar.style.gridTemplateColumns).toBe("");
  expect(button("Agent IA").getAttribute("aria-pressed")).toBe("false");
  expect(button("Trame").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Quitter la vue complète"));
  expect(separator().getAttribute("aria-valuenow")).toBe(width);
  expect(button("Agent IA").getAttribute("aria-pressed")).toBe("true");
  expect(button("Trame").getAttribute("aria-pressed")).toBe("true");
  expect(bar.firstElementChild.contains(button("Agent IA"))).toBe(true);
  expect(bar.lastElementChild.contains(button("Trame"))).toBe(true);
  fireEvent.mouseDown(button("Options de la vue partagée"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Agrandir la vue de gauche" }));
  expect(button("Agent IA").getAttribute("aria-pressed")).toBe("true");
  expect(button("Trame").getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(button("Quitter la vue complète"));
  expect(separator().getAttribute("aria-valuenow")).toBe(width);
});

test("la vue partagée garde le volet épinglé, se redimensionne au clavier et se permute", async () => {
  enableSplit();
  const { ui, button } = await mount();
  fireEvent.click(button("Scinder la vue"));
  const separator = ui.getByRole("separator", { name: "Redimensionner les vues" });
  const left = () => document.getElementById(separator.getAttribute("aria-controls")).dataset.view;
  const width = () => Number(separator.getAttribute("aria-valuenow"));
  expect(left()).toBe("chat");
  const initial = width();
  fireEvent.keyDown(separator, { key: "ArrowRight" });
  expect(width()).toBeGreaterThan(initial);
  fireEvent.keyDown(separator, { key: "End" });
  expect(width()).toBe(Number(separator.getAttribute("aria-valuemax")));
  fireEvent.click(button("Trame"));
  expect(left()).toBe("chat");
  expect(button("Planches").getAttribute("aria-pressed")).toBe("false");
  fireEvent.mouseDown(button("Options de la vue partagée"), { button: 0 });
  fireEvent.click(await ui.findByRole("menuitem", { name: "Permuter les vues" }));
  expect(left()).toBe("script");
  fireEvent.click(button("Aperçu"));
  expect(button("Trame").getAttribute("aria-pressed")).toBe("true");
  expect(button("Aperçu").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Quitter la vue partagée"));
  expect(button("Trame").getAttribute("aria-pressed")).toBe("false");
  expect(button("Aperçu").getAttribute("aria-pressed")).toBe("true");
  expect(separator.isConnected).toBe(false);
});
