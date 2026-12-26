import { expect, test } from "bun:test";
import { act, fireEvent, within } from "@testing-library/react/pure";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { mount, project, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openBoard } from "./board-test-utils";

setupProjectTabs();

const result = value => ({ localQueryResult: () => value, onUpdate: () => () => {} });
const queries = {
  "auth:getCurrentUser": result({ _id: project.ownerId }),
  "agent/keys:connection": result({ connected: false }),
  "agent/studio:conversations": result([{ title: "Conversation 1", implicit: true }]),
  "agent/studio:get": result({ settings: defaultOptions, cards: [], memory: [], supportsStoryPlan: true }),
  "agent/studio:messages": result({ page: [], isDone: true, continueCursor: "" }),
};

test("Trame donne accès aux références du brouillon avant d’ouvrir l’agent, sans envoi", async () => {
  window.PointerEvent ??= window.MouseEvent;
  const calls = [];
  const studio = await mount(project, "/atelier", "L’orage", { queries, mutation: async (...args) => calls.push(args) });
  const { dialog, click, tab } = await openBoard(studio);
  tab("Références IA");
  expect(await dialog.findByText("Nouvelle conversation")).toBeTruthy();
  expect(dialog.getByText("Aucune référence supplémentaire.")).toBeTruthy();
  const waiting = within(dialog.getByRole("list", { name: "Indisponibles pour ce message" }));
  expect(dialog.getByRole("heading", { name: /Références jointes.*0/ })).toBeTruthy();
  expect(waiting.getAllByRole("switch", { checked: true })).toHaveLength(2);
  expect(dialog.queryByRole("list", { name: "À activer" })).toBeNull();
  expect(dialog.getByRole("region", { name: "À créer dans Série" })).toBeTruthy();
  expect(dialog.queryByRole("button", { name: /Consulter le récit/ })).toBeNull();
  expect(dialog.getByText(/Ajoute du texte ou un dessin/)).toBeTruthy();
  expect(dialog.queryByRole("button", { name: "Exporter (.txt)" })).toBeNull();
  fireEvent.click(dialog.getByRole("switch", { name: /Inclure la mémoire narrative/ }));
  for (const [title, kind] of [["Styles", "style"], ["Personnages", "personnage"]]) {
    expect(dialog.queryByRole("button", { name: "Ajouter un " + kind })).toBeNull();
    click("Ouvrir dans Série · " + title);
    expect(dialog.getByRole("tab", { name: "Série", selected: true })).toBeTruthy();
    click("Ajouter un " + kind);
    const menu = within(await studio.ui.findByRole("dialog", { name: "Ajouter un " + kind }));
    expect(menu.getByRole("textbox", { name: "Nom du " + kind })).toBeTruthy();
    expect(menu.getByRole("textbox", { name: "Description du " + kind })).toBeTruthy();
    expect(menu.getByRole("button", { name: "Choisir une image" })).toBeTruthy();
    fireEvent.click(menu.getByRole("button", { name: "Annuler" }));
    click("Voir les références IA");
  }
  click("Écrire la trame du chapitre");
  click("Déplier · Scénario du chapitre");
  const field = dialog.getByLabelText("Scénario du chapitre");
  field.focus();
  fireEvent.input(field, { target: { value: "La forêt avance." } });
  fireEvent.keyUp(field, { key: "End" });
  fireEvent.blur(field);
  tab("Références IA");
  expect(dialog.getByText("La forêt avance.")).toBeTruthy();
  expect(dialog.getByRole("heading", { name: /Références jointes.*1/ })).toBeTruthy();
  expect(within(dialog.getByRole("list", { name: "Pour cette conversation" })).getByText("Extraits de la trame")).toBeTruthy();
  click("Terminer");
  const modes = within(studio.ui.getByRole("group", { name: "Panneau de droite" }));
  expect(modes.getByRole("button", { name: "Propriétés", pressed: true })).toBeTruthy();
  await act(async () => fireEvent.click(modes.getByRole("button", { name: "Agent IA" })));
  const references = studio.button(/Références · Mémoire narrative désactivée/);
  expect(references.textContent).toContain("Extraits de la trame");
  fireEvent.click(references);
  const reopened = within(await studio.ui.findByRole("dialog", { name: "Trame" }));
  expect(reopened.getByRole("tab", { name: "Références IA", selected: true })).toBeTruthy();
  expect(reopened.getByRole("switch", { name: /Inclure la mémoire narrative/ }).getAttribute("aria-checked")).toBe("false");
  fireEvent.click(reopened.getByRole("button", { name: "Retour à la conversation" }));
  expect(calls).toEqual([]);
  fireEvent.click(modes.getByRole("button", { name: "Propriétés" }));
  const again = await openBoard(studio);
  expect(again.dialog.getByRole("tab", { name: "Chapitre", selected: true })).toBeTruthy();
  again.tab("Références IA");
  again.click("Ouvrir la conversation · Nouvelle conversation");
  expect(studio.ui.queryByRole("dialog", { name: "Trame" })).toBeNull();
  expect(modes.getByRole("button", { name: "Agent IA", pressed: true })).toBeTruthy();
  expect(studio.ui.getByRole("textbox", { name: "Message à l’agent" })).toBeTruthy();
  expect(calls).toEqual([]);
});

test("l’onglet propose la connexion aux invités sans bloquer l’écriture", async () => {
  const { dialog, tab, click } = await openBoard(await mount());
  tab("Série");
  click("Ouvrir Histoire et univers");
  expect(dialog.getByRole("link", { name: "Se connecter à Trame" }).getAttribute("href")).toContain("/sign-in");
  click("Revenir aux cartes");
  expect(dialog.getByRole("button", { name: "Utiliser cette trame" })).toBeTruthy();
  tab("Références IA");
  expect(dialog.getByRole("link", { name: "Se connecter à Trame" }).getAttribute("href")).toContain("/sign-in");
  tab("Pages et dialogues");
  expect(dialog.getByLabelText("Scénario du chapitre")).toBeTruthy();
});

test("les personnages sont suggérés dans les cartes et dialogues sans réactiver leur fiche IA", async () => {
  window.PointerEvent ??= window.MouseEvent;
  const calls = [];
  const studio = await mount(project, "/atelier", "L’orage", {
    queries: { ...queries,
      "agent/studio:conversations": result([{ title: "Le port", working: false }]),
      "agent/studio:get": result({ settings: defaultOptions, memory: [], supportsStoryPlan: true, cards: [
        { _id: "iris", kind: "character", name: "Iris", description: "Veste rouge", enabled: true },
        { _id: "emile", kind: "character", name: "Émile", description: "Manteau vert", enabled: false },
        { _id: "art", kind: "style", name: "Aquarelle", description: "Lavis", enabled: false },
      ] }),
    },
    mutation: async (...args) => calls.push(args),
  });
  const { tab, dialog, click } = await openBoard(studio);
  const references = () => dialog.getByRole("tab", { name: "Références IA" });
  async function pick(label) {
    const field = await dialog.findByRole("combobox", { name: label });
    field.focus();
    fireEvent.mouseDown(field, { button: 0 });
    fireEvent.click(field);
    fireEvent.input(field, { target: { value: "emi" } });
    fireEvent.keyUp(field, { key: "i" });
    const options = within(document.body);
    const emile = await options.findByRole("option", { name: /Émile/ });
    expect(options.queryByRole("option", { name: /Iris/ })).toBeNull();
    fireEvent.click(emile);
    expect(field.value).toBe("Émile");
    fireEvent.blur(field);
  }
  click("Idée libre");
  await pick("Personnage ou point de vue");
  tab("Pages et dialogues");
  click("Ajouter une bulle · Interlude");
  await pick(/Personnage · Dialogue/);
  tab("Série");
  click("Ouvrir Personnages");
  expect(dialog.getByText("2 apparitions")).toBeTruthy();
  expect(dialog.getByText("Non jointe")).toBeTruthy();
  const count = references().textContent;
  tab("Références IA");
  expect(count).toContain(dialog.getByRole("heading", { name: /Références jointes/ }).querySelector("span").textContent);
  expect(dialog.getByRole("switch", { name: /Émile/ }).getAttribute("aria-checked")).toBe("false");
  tab("Série");
  expect(dialog.getByRole("button", { name: "Ouvrir Personnages", pressed: true })).toBeTruthy();
  fireEvent.click(dialog.getByText("2 apparitions"));
  click("Chapitre · Idée");
  expect(dialog.getByLabelText("Personnage ou point de vue").value).toBe("Émile");
  const field = dialog.getByLabelText("Personnage ou point de vue");
  field.focus();
  fireEvent.input(field, { target: { value: "Une voix lointaine" } });
  fireEvent.keyUp(field, { key: "e" });
  fireEvent.blur(field);
  tab("Série");
  expect(dialog.getByText("1 apparition")).toBeTruthy();
  tab("Chapitre");
  expect(dialog.getByLabelText("Personnage ou point de vue").value).toBe("Une voix lointaine");
  expect(calls).toEqual([]);
});

test("Série donne accès au texte privé sans ouvrir le panneau de l’agent ni sélectionner un fournisseur", async () => {
  const calls = [];
  const studio = await mount(project, "/atelier", "L’orage", { queries, mutation: async (...args) => calls.push(args) });
  const { tab, dialog, click } = await openBoard(studio);
  tab("Série");
  const guide = await dialog.findByRole("textbox", { name: "Histoire et univers" });
  expect(guide.value).toBe("");
  expect(dialog.getByRole("group", { name: "Trame narrative" })).toBeTruthy();
  click("Déplier · Résumé de l’intrigue");
  expect(dialog.getByLabelText("Résumé de l’intrigue")).not.toBe(guide);
  click("Voir les références IA");
  expect(dialog.getByRole("tab", { name: "Références IA", selected: true })).toBeTruthy();
  expect(dialog.getByText("Aucune référence supplémentaire.")).toBeTruthy();
  expect(calls).toEqual([]);
});
