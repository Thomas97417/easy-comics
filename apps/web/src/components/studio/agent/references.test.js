import { expect, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { withStudio } from "./conversations-test-utils";

test("le chapitre local partage ses fiches, tandis que le récapitulatif respecte la désactivation du scénario", () =>
  withStudio(async ({ agents, ui, agent, send }) => {
    const button = (name) => ui.getByRole("button", { name });
    const click = (element) => act(async () => fireEvent.click(element));
    await click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    await click(button(/^Références · 2 fiches actives/));
    expect(ui.getByRole("heading", { name: "Fiches de la série" })).toBeTruthy();
    expect(ui.getByText("« Le phare »")).toBeTruthy();
    await click(button("Modifier Histoire et univers"));
    expect(ui.getByText(/tous les chapitres de « Le phare »/)).toBeTruthy();
    await click(button("Enregistrer"));
    await click(ui.getByRole("switch", { name: /Utiliser la fiche « Histoire et univers »/ }));
    await click(button("Supprimer Iris"));
    expect(ui.getByText(/Supprimer « Iris » de tous les chapitres/)).toBeTruthy();
    await click(button("Supprimer"));
    await click(button("Retour à la conversation"));
    await click(ui.getByRole("checkbox", { name: /Joindre le récapitulatif/ }));
    await send("Prépare la suite.");
    await waitFor(() => expect(agent.sent).toHaveLength(1));
    expect(agent.sent[0]).toMatchObject({ seriesId: "phare", expectedCardIds: [] });
    const context = JSON.parse(agent.sent[0].context);
    expect(context.previousEpisodes[0].title).toBe("L’arrivée");
    expect(context.seriesNotes).toBeUndefined();
  }, {
    series: { id: "phare", title: "Le phare" },
    cards: [
      { _id: "guide", kind: "story", name: "Histoire et univers", description: "La fin secrète" },
      { _id: "iris", kind: "character", name: "Iris", description: "Casquette vermillon" },
    ],
  }));

test("Histoire et univers offre un seul champ texte, même avec huit fiches visuelles", () =>
  withStudio(async ({ agents, ui }) => {
    const button = (name) => ui.getByRole("button", { name });
    const click = (name) => act(async () => fireEvent.click(button(name)));
    const story = () => ui.getByRole("textbox", { name: "Grandes lignes du scénario" });
    const write = (value) => {
      const field = story();
      fireEvent.focusIn(field);
      fireEvent.change(field, { target: { value } });
      fireEvent.keyUp(field, { key: "End" });
    };
    const toggle = () => ui.getByRole("switch", { name: "Utiliser la fiche « Histoire et univers »" });
    const add = "Ajouter la fiche Histoire et univers";
    const text = "Chaque mensonge efface un souvenir.\nIris cherche son frère.";
    fireEvent.click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    await click(/^Références · 8 fiches actives/);
    expect(button("Ajouter un style").disabled).toBe(true);
    await click(add);
    expect(ui.queryByRole("button", { name: "Choisir une image" })).toBeNull();
    expect(ui.queryByRole("textbox", { name: /^Nom/ })).toBeNull();
    expect(button("Enregistrer").disabled).toBe(true);
    expect(story().maxLength).toBe(6000);
    write(text);
    expect(button("Enregistrer").disabled).toBe(false);
    await click("Enregistrer");
    expect(ui.queryByRole("button", { name: add })).toBeNull();
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    expect(button(/^Références · 9 fiches actives/)).toBeTruthy();
    await act(async () => fireEvent.click(toggle()));
    await click("Modifier Histoire et univers");
    expect(story().value).toBe(text);
    write("Iris cherche sa sœur.");
    await click("Enregistrer");
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    await act(async () => fireEvent.click(toggle()));
    expect(ui.getByText("Iris cherche sa sœur.")).toBeTruthy();
    await click("Supprimer Histoire et univers");
    await click("Supprimer");
    expect(button(add).disabled).toBe(false);
    expect(button("Ajouter un personnage").disabled).toBe(true);
  }, {
    cards: Array.from({ length: 8 }, (_, i) => ({
      _id: String(i), name: "Iris " + (i + 1), kind: "character", description: "Hologramme bleu",
    })),
  }));

test("les fiches de référence restent disponibles sans mémoire et partagent la limite du projet", () =>
  withStudio(async ({ agent, agents, ui, typeMessage, field }) => {
    const button = (name) => ui.getByRole("button", { name });
    const click = (name) => act(async () => fireEvent.click(button(name)));
    const group = (name) => within(ui.getByRole("region", { name }));
    fireEvent.click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    typeMessage("Conserve la même ambiance.");
    const references = button(/Références · 7 fiches actives · Mémoire narrative activée/);
    fireEvent.click(references);
    fireEvent.click(ui.getByRole("switch", { name: /Inclure la mémoire narrative/ }));
    expect(references.getAttribute("aria-label")).toContain("Mémoire narrative désactivée");

    await click("Ajouter un style");
    const name = ui.getByRole("textbox", { name: "Nom du style" });
    expect(button("Enregistrer").disabled).toBe(true);
    fireEvent.focusIn(name);
    fireEvent.change(name, { target: { value: "Encre bleue" } });
    fireEvent.keyUp(name, { key: "End" });
    await click("Enregistrer");
    expect(group("Styles").getByRole("button", { name: "Modifier Encre bleue" })).toBeTruthy();
    expect(ui.getByRole("switch", { name: "Utiliser la fiche « Encre bleue »" }).getAttribute("aria-checked")).toBe("true");
    expect(group("Personnages").getByText("Iris 1")).toBeTruthy();
    expect(references.getAttribute("aria-label")).toContain("8 fiches");
    expect(button("Ajouter un personnage").disabled).toBe(true);
    expect(button("Ajouter un style").disabled).toBe(true);

    await click("Modifier Iris 1");
    expect(ui.getByRole("heading", { name: "Personnages" })).toBeTruthy();
    expect(ui.getByRole("textbox", { name: "Nom du personnage" }).value).toBe("Iris 1");
    expect(ui.queryByRole("group", { name: "Type de fiche" })).toBeNull();
    await click("Enregistrer");
    expect(group("Personnages").getByText("Iris 1")).toBeTruthy();
    expect(group("Styles").queryByText("Iris 1")).toBeNull();
    await click("Modifier Encre bleue");
    expect(ui.getByRole("heading", { name: "Styles" })).toBeTruthy();
    expect(ui.getByRole("textbox", { name: "Nom du style" }).value).toBe("Encre bleue");
    expect(ui.queryByRole("group", { name: "Type de fiche" })).toBeNull();
    await click("Enregistrer");
    expect(group("Styles").getByText("Encre bleue")).toBeTruthy();
    await click("Supprimer Encre bleue");
    await click("Annuler");
    expect(button("Ajouter un style").disabled).toBe(true);
    await click("Supprimer Encre bleue");
    await click("Supprimer");
    expect(group("Styles").queryByText("Encre bleue")).toBeNull();
    expect(button("Ajouter un style").disabled).toBe(false);
    expect(references.getAttribute("aria-label")).toContain("7 fiches actives · Mémoire narrative désactivée");
    fireEvent.keyDown(button("Ajouter un style"), { key: "Escape" });
    expect(document.activeElement).toBe(references);
    expect(field().value).toBe("Conserve la même ambiance.");
    expect(agent.memories).toEqual([]);
  }, {
    cards: Array.from({ length: 7 }, (_, i) => ({
      _id: String(i), name: "Iris " + (i + 1), kind: "character", description: "Hologramme bleu",
    })),
  }));

test("les choix de fiches restent propres au fil, y compris avant le premier envoi", () =>
  withStudio(async ({ agents, ui, openDraft, send, agent, choose }) => {
    const button = (name) => ui.getByRole("button", { name });
    const toggle = (name) => ui.getByRole("switch", { name: `Utiliser la fiche « ${name} »` });
    const checked = (name) => toggle(name).getAttribute("aria-checked");
    const click = (element) => act(async () => fireEvent.click(element));
    await click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    const references = button(/^Références · 2 fiches actives/);
    await click(references);
    expect(checked("Iris")).toBe("true");
    await click(toggle("Iris"));
    expect(checked("Iris")).toBe("false");
    expect(checked("Aquarelle")).toBe("true");
    expect(references.getAttribute("aria-label")).toContain("1 fiche active · Mémoire narrative activée");
    expect(references.textContent).toBe("");
    await click(button("Modifier Iris"));
    await click(button("Enregistrer"));
    expect(checked("Iris")).toBe("false");
    await click(toggle("Aquarelle"));
    expect(references.getAttribute("aria-label")).toContain("Aucune fiche active");
    expect(references.querySelector(".lucide-book-open-check")).toBeTruthy();
    await click(button("Retour à la conversation"));
    await openDraft();
    const before = agent.mutations.length;
    const draftReferences = button(/^Références · 2 fiches actives/);
    await click(draftReferences);
    const buttonStyle = draftReferences.className;
    expect(checked("Iris")).toBe("true");
    expect(checked("Aquarelle")).toBe("true");
    await click(ui.getByRole("switch", { name: /Inclure la mémoire narrative/ }));
    await click(toggle("Aquarelle"));
    expect(checked("Iris")).toBe("true");
    expect(checked("Aquarelle")).toBe("false");
    expect(draftReferences.querySelector(".lucide-book-open-check")).toBeTruthy();
    expect(draftReferences.textContent).toBe("");
    expect(draftReferences.className).toBe(buttonStyle);
    await click(toggle("Iris"));
    expect(draftReferences.querySelector(".lucide-book-open")).toBeTruthy();
    expect(draftReferences.className).toBe(buttonStyle);
    await click(toggle("Iris"));
    await click(button("Retour à la conversation"));
    expect(agent.mutations).toHaveLength(before);
    await choose(/^Conversation 1/);
    expect(button(/^Références · Aucune fiche active · Mémoire narrative activée/)).toBeTruthy();
    await openDraft();
    expect(button(/^Références · 1 fiche active · Mémoire narrative désactivée/)).toBeTruthy();
    await send("Prépare la suite.");
    expect(agent.sent[0].expectedCardIds).toEqual(["iris"]);
    expect(agent.sent[0].initialDisabledCardIds).toEqual(["bleu"]);
    expect(agent.memories).toEqual([undefined]);
    await click(button(/^Références · 1 fiche active/));
    expect(checked("Aquarelle")).toBe("false");
    await click(toggle("Aquarelle"));
    expect(checked("Aquarelle")).toBe("true");
    await click(button("Retour à la conversation"));
    await choose(/^Conversation 1/);
    expect(button(/^Références · Aucune fiche active/)).toBeTruthy();
    await choose(/^Prépare la suite/);
    expect(button(/^Références · 2 fiches actives · Mémoire narrative désactivée/)).toBeTruthy();
    await openDraft();
    expect(button(/^Références · 2 fiches actives · Mémoire narrative activée/)).toBeTruthy();
  }, {
    cards: [
      { _id: "iris", kind: "character", name: "Iris", description: "Hologramme" },
      { _id: "bleu", kind: "style", name: "Aquarelle", description: "Bleu" },
    ],
  }));
