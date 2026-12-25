import { expect, test } from "bun:test";
import { act, fireEvent, waitFor } from "@testing-library/react/pure";
import { withStudio } from "../../agent/conversations-test-utils";

test("le texte privé de la série se modifie dans Série et se désactive indépendamment du récapitulatif", () =>
  withStudio(async ({ agents, ui, agent, send }) => {
    const button = (name) => ui.getByRole("button", { name });
    const click = (element) => act(async () => fireEvent.click(element));
    await click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    const references = button(/^Références · 1 fiche active/);
    expect(references.textContent).toContain("Histoire et univers");
    await click(references);
    expect(ui.getByRole("heading", { name: "Repères de la série" })).toBeTruthy();
    expect(ui.getByText("« Le phare »")).toBeTruthy();
    const included = () => ui.getByRole("region", { name: /Références jointes/ }).textContent;
    expect(included()).toContain("Histoire et univers");
    expect(included()).toContain("Texte entier");
    expect(ui.getByText("La fin secrète")).toBeTruthy();
    await click(button("Modifier dans Série · Histoire et univers"));
    expect(ui.getByRole("tab", { name: "Série", selected: true })).toBeTruthy();
    const field = ui.getByRole("textbox", { name: "Histoire et univers" });
    expect(field.value).toBe("La fin secrète");
    fireEvent.focusIn(field);
    fireEvent.change(field, { target: { value: "Le phare abrite un secret." } });
    fireEvent.keyUp(field, { key: "End" });
    await click(button("Enregistrer le texte"));
    await click(button("Voir les références IA"));
    expect(ui.getByText("Le phare abrite un secret.")).toBeTruthy();
    await click(ui.getByRole("switch", { name: /Joindre Histoire et univers/ }));
    expect(included()).not.toContain("Histoire et univers");
    expect(references.textContent).not.toContain("Histoire et univers");
    expect(ui.queryByRole("button", { name: "Supprimer Iris" })).toBeNull();
    await click(button("Ouvrir dans Série · Personnages"));
    await click(button("Supprimer Iris"));
    expect(ui.getByText(/Supprimer « Iris » de tous les chapitres/)).toBeTruthy();
    await click(button("Supprimer"));
    await click(button("Voir les références IA"));
    await click(ui.getByRole("switch", { name: /Joindre le récapitulatif/ }));
    expect(ui.getByRole("list", { name: "Pour ce message uniquement" }).textContent).toContain("Récapitulatif");
    await click(button("Retour à la conversation"));
    expect(references.textContent).toContain("Cet envoi uniquement");
    expect(references.textContent).toContain("Récapitulatif");
    await send("Prépare la suite.");
    await waitFor(() => expect(agent.sent).toHaveLength(1));
    expect(references.textContent).not.toContain("Récapitulatif");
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
    const story = () => ui.getByRole("textbox", { name: "Histoire et univers" });
    const write = (value) => {
      const field = story();
      fireEvent.focusIn(field);
      fireEvent.change(field, { target: { value } });
      fireEvent.keyUp(field, { key: "End" });
    };
    const toggle = () => ui.getByRole("switch", { name: /Joindre Histoire et univers/ });
    const add = "Écrire dans Série · Histoire et univers";
    const text = "Chaque mensonge efface un souvenir.\nIris cherche son frère.";
    fireEvent.click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    const references = button(/^Références · 8 fiches actives/);
    await act(async () => fireEvent.click(references));
    expect(ui.queryByRole("button", { name: "Ajouter un style" })).toBeNull();
    await click(add);
    expect(ui.queryByRole("button", { name: "Choisir une image" })).toBeNull();
    expect(ui.queryByRole("textbox", { name: /^Nom/ })).toBeNull();
    expect(button("Enregistrer le texte").disabled).toBe(true);
    expect(story().maxLength).toBe(6000);
    write(text);
    await click("Ouvrir Personnages");
    expect(button("Ajouter un personnage").disabled).toBe(true);
    await click("Reprendre dans Série");
    expect(story().value).toBe(text);
    expect(button("Enregistrer le texte").disabled).toBe(false);
    expect(ui.getByText("Histoire et univers · Texte non enregistré")).toBeTruthy();
    await act(async () => fireEvent.click(ui.getByRole("tab", { name: "Chapitre" })));
    await click("Reprendre dans Série");
    expect(story().value).toBe(text);
    await click("Voir les références IA");
    expect(ui.queryByRole("textbox", { name: "Histoire et univers" })).toBeNull();
    expect(references.textContent).not.toContain("Histoire et univers");
    await click("Reprendre dans Série · Histoire et univers");
    expect(story().value).toBe(text);
    await click("Enregistrer le texte");
    expect(ui.queryByText("Histoire et univers · Texte non enregistré")).toBeNull();
    expect(ui.queryByRole("button", { name: add })).toBeNull();
    expect(ui.queryByRole("switch", { name: /Joindre Histoire et univers/ })).toBeNull();
    await click("Voir les références IA");
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    expect(references.getAttribute("aria-label")).toContain("8 fiches actives");
    expect(references.textContent).toContain("Histoire et univers");
    await act(async () => fireEvent.click(toggle()));
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    await click("Modifier dans Série · Histoire et univers");
    expect(story().value).toBe(text);
    write("Iris cherche sa sœur.");
    await click("Enregistrer le texte");
    await click("Voir les références IA");
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    await act(async () => fireEvent.click(toggle()));
    await click("Modifier dans Série · Histoire et univers");
    expect(story().value).toBe("Iris cherche sa sœur.");
    await click("Supprimer Histoire et univers");
    await click("Supprimer");
    expect(story().value).toBe("");
    await click("Voir les références IA");
    expect(button(add).disabled).toBe(false);
    expect(ui.queryByRole("button", { name: "Ajouter un personnage" })).toBeNull();
  }, {
    cards: Array.from({ length: 8 }, (_, i) => ({
      _id: String(i), name: "Iris " + (i + 1), kind: "character", description: "Hologramme bleu",
    })),
  }));

test("seuls les repères enregistrés sont joints au fil choisi, même quand les extraits sont coupés", () =>
  withStudio(async ({ agents, ui, agent, send, openDraft, typeMessage, field, choose }) => {
    const click = element => act(async () => fireEvent.click(element));
    const button = name => ui.getByRole("button", { name });
    const refs = () => click(button(/^Références ·/));
    const toggle = () => ui.getByRole("switch", { name: /Joindre Histoire et univers/ });
    await click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    await refs();
    await click(toggle());
    await click(button("Retour à la conversation"));
    await openDraft();
    typeMessage("Développe la suite.");
    await refs();
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    await click(ui.getByRole("switch", { name: /Joindre les extraits/ }));
    await click(button(/Modifier dans Série/));
    const input = ui.getByRole("textbox", { name: "Histoire et univers" });
    fireEvent.focusIn(input);
    fireEvent.change(input, { target: { value: "Brouillon privé." } });
    fireEvent.keyUp(input, { key: "End" });
    await click(button("Voir les références IA"));
    expect(ui.getByText("La ville flotte.")).toBeTruthy();
    expect(ui.queryByText("Brouillon privé.")).toBeNull();
    await click(button("Retour à la conversation"));
    expect(field().value).toBe("Développe la suite.");
    expect(agent.mutations).not.toContain("agent/studio:saveCard");
    await send(field().value);
    await waitFor(() => expect(agent.sent).toHaveLength(1));
    expect(agent.sent[0].expectedCardIds).toEqual(["univers"]);
    expect(agent.sent[0].initialSettings.includeStoryPlan).toBe(false);
    expect(JSON.parse(agent.sent[0].context).storyPlan).toBeUndefined();
    expect(JSON.stringify(agent.sent[0])).not.toContain("Brouillon privé.");
    await choose(/^Conversation 1/);
    await refs();
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    await click(button(/Reprendre dans Série/));
    expect(ui.getByRole("textbox", { name: "Histoire et univers" }).value).toBe("Brouillon privé.");
    await click(button("Annuler les modifications du texte"));
    expect(ui.getByRole("textbox", { name: "Histoire et univers" }).value).toBe("La ville flotte.");
  }, {
    scenario: "Iris découvre le port.",
    cards: [{ _id: "univers", kind: "story", name: "Histoire et univers", description: "La ville flotte." }],
  }));

test("les changements d’un autre chapitre protègent la version partagée lors de la suppression et de l’écriture", () => {
  const guide = { _id: "guide", kind: "story", name: "Histoire et univers", description: "Le phare est rouge." };
  return withStudio(async ({ agents, ui, agent }) => {
    const click = async name => act(async () => fireEvent.click(ui.getByRole("button", { name })));
    const field = () => ui.getByRole("textbox", { name: "Histoire et univers" });
    const externalChange = description => act(async () => agent.setCards([{ ...guide, description }]));
    fireEvent.click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    await click(/^Références ·/);
    await click(/Modifier dans Série/);
    await click("Supprimer Histoire et univers");
    await externalChange("Le phare est bleu.");
    expect(ui.queryByRole("button", { name: "Supprimer" })).toBeNull();
    expect(field().value).toBe("Le phare est bleu.");
    fireEvent.focusIn(field());
    fireEvent.change(field(), { target: { value: "Le phare est vert." } });
    fireEvent.keyUp(field(), { key: "End" });
    await externalChange("Le phare est blanc.");
    expect(field().value).toBe("Le phare est vert.");
    expect(ui.queryByRole("button", { name: "Enregistrer le texte" })).toBeNull();
    await click("Recharger le texte enregistré");
    expect(field().value).toBe("Le phare est blanc.");
    expect(agent.mutations).not.toContain("agent/studio:removeCard");
    expect(agent.mutations).not.toContain("agent/studio:saveCard");
  }, { series: { id: "phare", title: "Le phare" }, cards: [guide] });
});
