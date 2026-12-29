import { expect, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { withStudio } from "./conversations-test-utils";
import { newPage, newText } from "@/lib/comic/model";

test("une demande envoyée depuis la première page partage le récit du chapitre jusqu’à la dernière page visible", () => {
  const otherPages = Array.from({ length: 7 }, (_, i) => {
    const page = newPage("Page " + (i + 2));
    if (i !== 5) page.layers.push({ ...newText(page, "bubble"), text: "Scène " + (i + 2), hidden: i === 6 });
    return page;
  });
  return withStudio(async ({ agents, ui, page, send, agent }) => {
    await act(async () => fireEvent.click(agents()));
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    expect(ui.getByRole("button", { name: /Mémoire narrative activée · 6 pages/ })).toBeTruthy();
    await send("Et ensuite, que se passe-t-il ?");
    await waitFor(() => expect(agent.sent).toHaveLength(1));
    const context = JSON.parse(agent.sent[0].context);
    expect(context.active).toBe(page.id);
    expect(context.memoryScope).toBe("chapter");
    expect(context.pages).toHaveLength(8);
    expect(agent.memories[0]).toHaveLength(6);
    expect(agent.memories[0].at(-1)).toMatchObject({ pageId: otherPages[4].id, excerpt: "Scène 6" });
  }, { otherPages });
});

test("l’aperçu est replié par défaut et conserve le choix d’affichage entre les conversations", () =>
  withStudio(async ({ agents, ui, agent, field, typeMessage, openDraft, choose }) => {
    const click = element => act(async () => fireEvent.click(element));
    const toggle = expanded => ui.getByRole("button", { name: /plier l’aperçu des références/, expanded });
    const references = () => ui.getByRole("button", { name: /^Références ·/ });
    await click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    typeMessage("Continue le dialogue.");
    expect(within(references()).getByText("2")).toBeTruthy();
    await click(toggle(false));
    const panel = document.getElementById(toggle(true).getAttribute("aria-controls"));
    expect(panel.hidden).toBe(false);
    expect(panel.textContent).toContain("Iris");
    const before = agent.mutations.length;
    await click(toggle(true));
    await waitFor(() => expect(panel.hidden).toBe(true));
    expect(toggle(false).type).toBe("button");
    expect(within(references()).getByText("2")).toBeTruthy();
    expect(ui.getByRole("textbox", { description: "Page 1" })).toBe(field());
    expect(ui.queryByRole("dialog")).toBeNull();
    expect(agent.mutations).toHaveLength(before);
    await click(references());
    await click(ui.getByRole("switch", { name: "Utiliser la fiche « Iris »" }));
    await click(ui.getByRole("button", { name: "Retour à la conversation" }));
    expect(panel.hidden).toBe(true);
    expect(within(references()).getByText("1")).toBeTruthy();
    await openDraft();
    await click(toggle(false));
    await choose(/^Conversation 1/);
    expect(toggle(true)).toBeTruthy();
    expect(panel.hidden).toBe(false);
    expect(panel.textContent).toContain("Mémoire · 1 page");
    expect(panel.textContent).not.toContain("Iris");
    expect(field().value).toBe("Continue le dialogue.");
    expect(agent.sent).toHaveLength(0);
  }, { cards: [{ _id: "iris", kind: "character", name: "Iris" }] }));

test("chaque référence apparaît une seule fois et suit son interrupteur sans perdre le focus", () =>
  withStudio(async ({ agents, ui, agent }) => {
    const click = element => act(async () => fireEvent.click(element));
    await click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    const button = ui.getByRole("button", { name: /^Références ·/ });
    const summary = within(button);
    expect(summary.getByText("3")).toBeTruthy();
    expect(summary.getByText("Iris")).toBeTruthy();
    expect(summary.getByText("Mémoire · 1 page")).toBeTruthy();
    expect(button.textContent).toContain("Extraits de la trame");
    await click(button);
    const included = within(ui.getByRole("region", { name: /Références jointes/ }));
    const others = within(ui.getByRole("region", { name: "Autres références" }));
    const count = () => included.getByRole("heading", { name: /Références jointes/ }).textContent;
    const iris = { name: "Utiliser la fiche « Iris »" };
    expect(count()).toContain("3");
    expect(included.getByRole("list", { name: "Pour cette conversation" }).children.length).toBe(3);
    expect(others.queryByRole("switch", iris)).toBeNull();
    expect(ui.getByRole("heading", { name: "Toujours inclus" })).toBeTruthy();
    expect(included.queryByText("Échanges récents")).toBeNull();
    const toggle = included.getByRole("switch", iris);
    toggle.focus();
    await click(toggle);
    expect(count()).toContain("2");
    expect(summary.getByText("2")).toBeTruthy();
    expect(summary.queryByText("Iris")).toBeNull();
    expect(included.queryByRole("switch", iris)).toBeNull();
    const available = within(others.getByRole("list", { name: "À activer" }));
    expect(document.activeElement).toBe(available.getByRole("switch", iris));
    expect(others.getAllByText("Iris")).toHaveLength(1);
    await click(available.getByRole("switch", iris));
    expect(included.getByRole("switch", iris)).toBe(document.activeElement);
    expect(count()).toContain("3");
    expect(summary.getByText("Iris")).toBeTruthy();
    expect(agent.sent).toHaveLength(0);
  }, {
    scenario: "Une lettre arrive.",
    cards: [{ _id: "iris", kind: "character", name: "Iris", description: "Casquette rouge" }],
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
    expect(within(references).getByText("+5")).toBeTruthy();
    expect(references.getAttribute("aria-label")).toContain("Iris 7");
    fireEvent.click(references);
    fireEvent.click(ui.getByRole("switch", { name: /Inclure la mémoire narrative/ }));
    expect(references.getAttribute("aria-label")).toContain("Mémoire narrative désactivée");

    expect(ui.queryByRole("button", { name: /Ajouter un (personnage|style)|Supprimer Iris|Modifier Iris/ })).toBeNull();
    await click("Ouvrir dans Série · Styles");
    expect(ui.getByRole("tab", { name: "Série", selected: true })).toBeTruthy();
    await click("Ajouter un style");
    const name = ui.getByRole("textbox", { name: "Nom du style" });
    expect(button("Enregistrer").disabled).toBe(true);
    fireEvent.focusIn(name);
    fireEvent.change(name, { target: { value: "Encre bleue" } });
    fireEvent.keyUp(name, { key: "End" });
    await click("Enregistrer");
    expect(group("Styles").getByRole("button", { name: "Modifier Encre bleue" })).toBeTruthy();
    expect(references.textContent).toContain("Encre bleue");
    expect(ui.queryByRole("switch", { name: /Utiliser la fiche/ })).toBeNull();
    expect(button("Ajouter un style").disabled).toBe(true);
    expect(references.getAttribute("aria-label")).toContain("8 fiches");
    await click("Voir les références IA");
    expect(ui.getByRole("switch", { name: "Utiliser la fiche « Encre bleue »" }).getAttribute("aria-checked")).toBe("true");
    expect(group("Références jointes au prochain message").getByText("Iris 1")).toBeTruthy();
    await click("Ouvrir dans Série · Personnages");
    expect(button("Ajouter un personnage").disabled).toBe(true);

    await click("Modifier Iris 1");
    expect(ui.getByRole("dialog", { name: "Modifier Iris 1" })).toBeTruthy();
    expect(ui.getByRole("textbox", { name: "Nom du personnage" }).value).toBe("Iris 1");
    expect(ui.queryByRole("group", { name: "Type de fiche" })).toBeNull();
    await click("Enregistrer");
    expect(group("Personnages").getByText("Iris 1")).toBeTruthy();
    await click("Ouvrir Styles");
    expect(group("Styles").queryByText("Iris 1")).toBeNull();
    await click("Modifier Encre bleue");
    expect(ui.getByRole("dialog", { name: "Modifier Encre bleue" })).toBeTruthy();
    expect(ui.getByRole("textbox", { name: "Nom du style" }).value).toBe("Encre bleue");
    expect(ui.queryByRole("group", { name: "Type de fiche" })).toBeNull();
    await click("Enregistrer");
    expect(group("Styles").getByText("Encre bleue")).toBeTruthy();
    await click("Supprimer Encre bleue");
    await act(async () => fireEvent.click(group("Styles").getByRole("button", { name: "Annuler" })));
    expect(button("Ajouter un style").disabled).toBe(true);
    await click("Supprimer Encre bleue");
    await click("Supprimer");
    expect(group("Styles").queryByText("Encre bleue")).toBeNull();
    expect(button("Ajouter un style").disabled).toBe(false);
    expect(references.getAttribute("aria-label")).toContain("7 fiches actives · Mémoire narrative désactivée");
    fireEvent.keyDown(button("Ajouter un style"), { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(references));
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
    expect(references.textContent).toContain("Aquarelle");
    expect(references.textContent).not.toContain("Iris");
    const beforePreview = agent.mutations.length;
    await click(button("Voir la fiche « Iris »"));
    expect(ui.getByText("Hologramme")).toBeTruthy();
    expect(checked("Iris")).toBe("false");
    expect(agent.mutations).toHaveLength(beforePreview);
    await click(button("Ouvrir dans Série · Personnages"));
    await click(button("Modifier Iris"));
    await click(button("Enregistrer"));
    await click(button("Voir les références IA"));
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
    expect(draftReferences.textContent).toContain("Iris");
    expect(draftReferences.textContent).not.toContain("Aquarelle");
    expect(draftReferences.className).toBe(buttonStyle);
    await click(toggle("Iris"));
    expect(draftReferences.querySelector(".lucide-book-open")).toBeTruthy();
    expect(within(draftReferences).getByText("0")).toBeTruthy();
    expect(draftReferences.textContent).toContain("Ajouter");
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

for (const supportsStoryPlan of [true, false]) {
  test("l’aperçu suit la demande et les extraits se désactivent indépendamment des fiches · " +
    (supportsStoryPlan ? "contexte" : "ancien serveur"), () =>
    withStudio(async ({ agents, ui, typeMessage, field, agent, send, reopen }) => {
      const button = name => ui.getByRole("button", { name });
      const click = element => act(async () => fireEvent.click(element));
      await click(agents());
      await ui.findByRole("textbox", { name: "Message à l’agent" });
      const request = "Relis le scénario du chapitre.";
      typeMessage(request);
      const references = button(/^Références · 1 fiche active/);
      expect(references.textContent).toContain("Extraits de la trame");
      await click(references);
      expect(ui.getByRole("dialog", { name: "Trame" })).toBeTruthy();
      const summary = () => ui.getByRole("region", { name: /Références jointes/ }).textContent;
      expect(summary()).toContain("Chapitre, Pages et dialogues");
      expect(summary()).toContain("Iris");
      expect(summary()).toContain("1 page · Textes et résumés");
      const excerpt = ui.getByText(/La route est coupée/);
      expect(excerpt.textContent.includes("Notes de scénario privées")).toBe(!supportsStoryPlan);
      await click(ui.getByRole("switch", { name: "Joindre les extraits de la trame" }));
      expect(summary()).not.toContain("Chapitre");
      expect(summary()).toContain("Iris");
      expect(ui.queryByText(/La route est coupée/)).toBeNull();
      await click(button("Retour à la conversation"));
      expect(field().value).toBe(request);
      expect(references.textContent).not.toContain("Extraits de la trame");
      expect(agent.sent).toHaveLength(0);
      await send(request);
      await waitFor(() => expect(agent.sent).toHaveLength(1));
      expect(agent.sent[0].text).toBe(request);
      expect(agent.sent[0].expectedCardIds).toEqual(["iris"]);
      expect(JSON.parse(agent.sent[0].context).storyPlan).toBeUndefined();
      expect(agent.memories[0]).toHaveLength(1);
      act(() => agent.finish(undefined, "Vérification terminée."));
      await reopen();
      const restored = button(/^Références · 1 fiche active/);
      expect(restored.getAttribute("aria-label").includes("Extraits désactivés")).toBe(supportsStoryPlan);
    }, {
      supportsStoryPlan, scenario: "La route est coupée.",
      cards: [{ _id: "iris", kind: "character", name: "Iris", description: "Casquette vermillon" }],
    }));
}
