import { expect, spyOn, test } from "bun:test";
import { maxNarrativeSummary } from "@my-better-t-app/backend/agent/narrative";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { toast } from "@/components/ui/toast";
import { mainConversation } from "@/lib/comic/agent/notifications";
import { withStudio } from "./conversations-test-utils";

function memoryControls(ui) {
  const references = () => ui.getByRole("button", { name: /^Références · Mémoire narrative/ });
  const toggle = () => ui.getByRole("switch", { name: "Inclure la mémoire narrative dans cette conversation" });
  const enabled = () => !!references().querySelector(".lucide-book-open-check");
  function toggleMemory() {
    fireEvent.click(references());
    fireEvent.click(toggle());
    fireEvent.click(ui.getByRole("button", { name: "Retour à la conversation" }));
  }
  return { references, toggle, enabled, toggleMemory };
}

test("un projet neuf reste sans historique jusqu’au premier envoi réussi", () =>
  withStudio(async ({ agent, agents, ui, field, picker, menu, openDraft, send }) => {
    expect(agents().textContent).toBe("Agent IA");
    fireEvent.click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    const tab = agents().closest("[data-sortable-view]");
    expect(tab.classList.contains("max-w-fit")).toBe(true);
    expect(within(picker()).getByText("Agent IA")).toBeTruthy();
    expect(picker().title).toBe("Nouvelle conversation · Tout le projet");
    await openDraft();
    const empty = await menu();
    expect(empty.getByText("Conversations récentes · 0")).toBeTruthy();
    expect(empty.queryByText("Conversation 1")).toBeNull();
    await openDraft();
    const { enabled, toggleMemory } = memoryControls(ui);
    toggleMemory();
    expect(agent.mutations).toEqual([]);
    const error = spyOn(toast, "error").mockImplementation(() => "toast");
    const mutation = spyOn(agent.client, "mutation").mockRejectedValueOnce(new Error("Envoi refusé"));
    try {
      await send("Une première idée");
      await waitFor(() => expect(error).toHaveBeenCalledTimes(1));
      expect(agent.keys()).toEqual([]);
      expect(field().value).toBe("Une première idée");
      expect(enabled()).toBe(false);
    } finally {
      mutation.mockRestore();
      error.mockRestore();
    }
    await act(async () => fireEvent.click(ui.getByRole("button", { name: "Envoyer" })));
    await waitFor(() => expect(agent.keys()).toHaveLength(1));
    expect(within(picker()).getByText("Une première idée")).toBeTruthy();
    expect(tab.classList.contains("max-w-fit")).toBe(false);
    expect(enabled()).toBe(false);
    expect((await menu()).getByText("Conversations récentes · 1")).toBeTruthy();
  }, { implicit: true }));

test("la fin du premier envoi ne rouvre pas le fil si on a changé de conversation", () =>
  withStudio(async ({ agent, agents, ui, picker, openDraft, send, choose, menu }) => {
    fireEvent.click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    await openDraft();
    const pending = Promise.withResolvers();
    const save = agent.client.mutation;
    const mutation = spyOn(agent.client, "mutation").mockImplementationOnce(async (...args) => {
      await pending.promise;
      return save(...args);
    });
    try {
      await send("Le port");
      await waitFor(() => expect(mutation).toHaveBeenCalledTimes(1));
      expect(ui.getByRole("article", { name: "Votre message" }).textContent).toContain("Le port");
      expect(agent.keys()).toHaveLength(1);
      await choose(/^Conversation 1/);
      expect(ui.queryByRole("article", { name: "Votre message" })).toBeNull();
      await act(async () => pending.resolve());
      await waitFor(() => expect(agent.keys()).toHaveLength(2));
      expect(picker().textContent).toContain("Conversation 1");
      expect((await menu()).getByRole("button", { name: /^Le port/ }).getAttribute("aria-current")).toBe("false");
      expect(agent.mutations.filter((name) => name === "agent/studio:selectConversation")).toHaveLength(1);
    } finally {
      pending.resolve();
      mutation.mockRestore();
    }
  }));

test("l’atelier garde les conversations actives et signale les réponses reçues hors du fil", () =>
  withStudio(async ({ agent, agents, canvas, ui, field, picker, menu, choose, openDraft, typeMessage, send, reopen,
    page, notifications, router, draftKey }) => {
    expect(canvas().getAttribute("aria-pressed")).toBe("true");
    expect(agents().getAttribute("aria-pressed")).toBe("false");
    fireEvent.keyDown(canvas(), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(agents());
    expect(canvas().getAttribute("aria-pressed")).toBe("false");
    expect(agents().getAttribute("aria-pressed")).toBe("true");
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    const { references, toggle, enabled, toggleMemory } = memoryControls(ui);
    const story = () => ui.getByRole("button", { name: /Consulter le récit.*1 page/ });
    const dialogToggle = () => ui.getByRole("switch", { name: "Inclure dans cette conversation" });
    expect(enabled()).toBe(true);
    expect(ui.queryByRole("switch", { name: /Inclure la mémoire narrative/ })).toBeNull();
    fireEvent.click(references());
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle());
    expect(ui.getByRole("tab", { name: "Références IA", selected: true })).toBeTruthy();
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    expect(ui.getByText("Aucune référence supplémentaire.")).toBeTruthy();
    fireEvent.click(story());
    await ui.findByText("Direction le port !");
    expect(dialogToggle().getAttribute("aria-checked")).toBe("false");
    fireEvent.click(dialogToggle());
    const edit = () => ui.findByRole("button", { name: "Ouvrir dans Pages et dialogues · Page 1" });
    expect(ui.queryByRole("button", { name: "Modifier le résumé · Page 1" })).toBeNull();
    const saveSummary = () => ui.getByRole("button", { name: "Enregistrer le résumé" });
    const summaryField = () => ui.getByRole("textbox", { name: "Résumé de la page" });
    function typeSummary(value) {
      const input = summaryField();
      fireEvent.focusIn(input);
      fireEvent.change(input, { target: { value } });
      fireEvent.keyUp(input, { key: "End" });
    }
    fireEvent.click(await edit());
    await ui.findByRole("textbox", { name: "Résumé de la page" });
    expect(summaryField().value).toBe("Direction le port !");
    expect(saveSummary().disabled).toBe(false);
    typeSummary("x".repeat(maxNarrativeSummary + 1));
    expect(saveSummary().disabled).toBe(true);
    typeSummary("  ");
    expect(saveSummary().disabled).toBe(true);
    fireEvent.click(ui.getByRole("button", { name: "Annuler" }));
    expect(await ui.findByText("Extrait")).toBeTruthy();
    expect(ui.queryByRole("switch", { name: "Inclure dans cette conversation" })).toBeNull();
    fireEvent.click(ui.getByRole("button", { name: "Terminé" }));
    expect(ui.getByRole("tab", { name: "Pages et dialogues", selected: true })).toBeTruthy();
    fireEvent.click(ui.getByRole("button", { name: "Résumés des pages" }));
    await ui.findByRole("button", { name: "Modifier le résumé · Page 1" });
    fireEvent.click(ui.getByRole("button", { name: "Voir les références IA" }));
    await ui.findByRole("button", { name: /Consulter le récit.*1 page/ });
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle());
    fireEvent.click(ui.getByRole("button", { name: "Retour à la conversation" }));
    await send("Préparer le décor");
    expect(agent.memories).toEqual([undefined]);
    expect(enabled()).toBe(false);
    typeMessage("Brouillon du décor");
    expect(agents().querySelector(".lucide-loader-circle")).toBeNull();
    expect(picker().querySelector(".lucide-loader-circle")).toBeTruthy();
    fireEvent.keyDown(agents(), { key: "ArrowRight" });
    expect(document.activeElement).toBe(canvas());
    expect(agents().textContent).toContain("Génération en cours");
    fireEvent.click(agents());
    expect(field().value).toBe("Brouillon du décor");
    expect(ui.queryByRole("button", { name: "Envoyer" })).toBeNull();
    expect(ui.getByRole("button", { name: "Arrêter après cet appel" }).disabled).toBe(false);

    await openDraft();
    expect(picker().textContent).not.toContain("Généraliste");
    expect(field().value).toBe("");
    typeMessage("Écrire le dialogue");
    await openDraft();
    expect(field().value).toBe("Écrire le dialogue");
    expect(agent.keys()).toHaveLength(1);
    const history = await menu();
    expect(history.getByText("Conversations récentes · 1")).toBeTruthy();
    expect(history.queryByText("Nouvelle conversation")).toBeNull();
    await act(async () => fireEvent.click(history.getByRole("button", { name: /^Préparer le décor/ })));
    expect(field().value).toBe("Brouillon du décor");
    await openDraft();
    expect(field().value).toBe("Écrire le dialogue");
    expect(enabled()).toBe(true);
    await act(async () => fireEvent.keyDown(field(), { key: "Enter" }));
    await waitFor(() => expect(agent.memories[1]).toMatchObject([{ pageId: page.id, excerpt: "Direction le port !" }]));
    expect(agent.keys()).toHaveLength(2);
    expect(picker().textContent).toMatch(/Écrire le dialogue.*Tout le projet/);
    expect(within(ui.getByRole("article", { name: "Votre message" })).getByText("Écrire le dialogue")).toBeTruthy();

    const [main, second] = agent.keys();
    act(() => agent.finish(main, "Le décor est prêt."));
    expect(notifications).toHaveBeenCalledTimes(1);
    expect(notifications.mock.calls[0][0]).toMatchObject({
      type: "info",
      title: "L’agent a répondu",
      description: "Préparer le décor",
      data: { position: "bottom-left" },
      actionProps: { children: "Ouvrir" },
    });
    expect(picker().textContent).toContain("Écrire le dialogue");
    expect(agents().textContent).toContain("Nouveau résultat");
    expect(picker().querySelector(".rounded-full")).toBeNull();
    const list = await menu();
    const active = list.getByRole("button", { name: /Écrire le dialogue.*En cours/ });
    expect(active.getAttribute("aria-current")).toBe("true");
    expect(active.firstElementChild.matches("svg.lucide-loader-circle")).toBe(true);
    expect(active.querySelectorAll("svg")).toHaveLength(1);
    const finished = list.getByRole("button", { name: /Préparer le décor.*Terminé.*Non lu/ });
    expect(finished.firstElementChild.querySelector(".rounded-full")).toBeTruthy();
    expect(finished.querySelector("svg")).toBeNull();
    fireEvent.keyDown(active, { key: "ArrowDown" });
    expect(document.activeElement).toBe(list.getByRole("button", { name: /Préparer le décor.*Page 1.*Non lu/ }));
    expect(agent.read).toHaveLength(0);
    fireEvent.click(list.getByRole("button", { name: "Par page" }));
    expect(list.getAllByRole("heading", { name: "Page 1" })).toHaveLength(1);
    fireEvent.click(list.getByRole("button", { name: /Préparer le décor.*Non lu/ }));
    await waitFor(() => expect(field().value).toBe("Brouillon du décor"));
    expect(ui.getByRole("button", { name: "Envoyer" }).disabled).toBe(false);
    expect(agent.read).toEqual([]);
    fireEvent.click(references());
    expect(agent.read).toEqual([main]);
    fireEvent.click(story());
    fireEvent.click(await edit());
    await ui.findByRole("textbox", { name: "Résumé de la page" });
    expect(summaryField().value).toBe("Au port");
    expect(saveSummary().disabled).toBe(true);
    typeSummary("En route vers le port");
    fireEvent.click(saveSummary());
    await ui.findByText("En route vers le port");
    expect(ui.getByText("Votre résumé")).toBeTruthy();
    fireEvent.click(ui.getByRole("button", { name: "Voir les références IA" }));
    fireEvent.click(story());
    await ui.findByText("En route vers le port");
    expect(dialogToggle().getAttribute("aria-checked")).toBe("false");
    fireEvent.click(ui.getByRole("button", { name: "Terminé" }));
    fireEvent.click(await ui.findByRole("button", { name: "Retour à la conversation" }));
    expect(field().value).toBe("Brouillon du décor");
    expect(agent.memories).toHaveLength(2);
    expect(within(ui.getByRole("article", { name: "Réponse de l’agent" })).getByText("Le décor est prêt.")).toBeTruthy();
    expect(agent.read).toEqual([main]);
    expect(agents().textContent).toContain("Génération en cours");
    expect(agents().querySelector(".lucide-loader-circle")).toBeTruthy();
    expect(picker().querySelector(".lucide-loader-circle")).toBeNull();
    const afterRead = await menu();
    expect(afterRead.queryByText("Terminé")).toBeNull();
    const running = afterRead.getByRole("button", { name: /Écrire le dialogue.*En cours/ });
    expect(running.firstElementChild.matches("svg.lucide-loader-circle")).toBe(true);
    expect(running.querySelectorAll("svg")).toHaveLength(1);
    await act(async () => fireEvent.click(running));
    fireEvent.click(ui.getByRole("button", { name: "Planches" }));
    act(() => agent.finish(second, "Le dialogue est prêt."));
    expect(ui.getByRole("button", { name: "Agent IA Nouveau résultat" })).toBeTruthy();
    expect(notifications).toHaveBeenCalledTimes(2);
    expect(agent.read).toEqual([main]);
    expect(ui.queryByRole("complementary", { name: "Agent IA" })).toBeNull();
    act(() => notifications.mock.calls[1][0].actionProps.onClick());
    expect(ui.getByRole("complementary", { name: "Agent IA" }).classList.contains("flex")).toBe(true);
    expect(within(ui.getByRole("article", { name: "Réponse de l’agent" })).getByText("Le dialogue est prêt.")).toBeTruthy();
    expect(agent.read).toEqual([main]);
    fireEvent.click(field());
    expect(agent.read).toEqual([main, second]);

    const beforeExample = agent.mutations.length;
    fireEvent.click(ui.getByRole("button", { name: "Exemples de demande" }));
    const example = await ui.findByRole("menuitem", { name: "Écrire un dialogue" });
    await act(async () => fireEvent.click(example));
    expect(field().value).toBe("Écris un dialogue de quatre répliques entre deux personnages dont l’un cache un secret.");
    expect(ui.getByRole("button", { name: "Envoyer" }).disabled).toBe(false);
    expect(agent.mutations).toHaveLength(beforeExample);
    toggleMemory();
    await send("Réviser le dialogue");
    await waitFor(() => expect(agent.memories).toHaveLength(3));
    expect(agent.memories[2]).toBeUndefined();
    act(() => agent.finish(second, "Le dialogue est révisé."));
    expect(agent.read).toEqual([main, second]);
    fireEvent.click(ui.getByText("Le dialogue est révisé."));
    expect(agent.read).toEqual([main, second, second]);
    expect(notifications).toHaveBeenCalledTimes(2);
    expect(ui.getByRole("button", { name: "Agent IA" })).toBeTruthy();

    await send("Préparer la chute");
    await waitFor(() => expect(agent.memories).toHaveLength(4));
    expect(agent.memories[3]).toBeUndefined();
    expect(enabled()).toBe(false);
    await act(async () => router.navigate({ to: "/decouvrir" }));
    expect(ui.getByRole("heading", { name: "Découvrir" })).toBeTruthy();
    act(() => agent.finish(second, "La chute est prête."));
    expect(notifications).toHaveBeenCalledTimes(3);
    const [notification] = notifications.mock.calls[2];
    expect(notification.data.position).toBe("bottom-left");
    await act(async () => notification.actionProps.onClick());
    expect(router.state.location.pathname).toBe("/atelier");
    expect(router.state.location.search).toMatchObject({ brouillon: draftKey, conversation: second });
    const answer = await ui.findByRole("article", { name: "Réponse de l’agent" });
    expect(within(answer).getByText("La chute est prête.")).toBeTruthy();
    expect(agent.read).toEqual([main, second, second]);
    fireEvent.click(answer);
    expect(agent.read).toEqual([main, second, second, second]);
    expect(enabled()).toBe(false);

    // Re-enable only the second conversation, then leave without sending another message.
    toggleMemory();
    expect((await reopen()).getByText("La chute est prête.")).toBeTruthy();
    expect(enabled()).toBe(true);

    // An explicit link overrides the saved conversation and becomes the new selection.
    await act(async () => router.navigate({ to: "/decouvrir" }));
    await act(async () => fireEvent.click(ui.getByRole("link", { name: "Découpage à valider" })));
    expect(router.state.location.search).toMatchObject({ brouillon: draftKey, conversation: mainConversation });
    expect(within(await ui.findByRole("article", { name: "Réponse de l’agent" })).getByText("Le décor est prêt.")).toBeTruthy();
    expect(enabled()).toBe(false);
    await choose(/^Préparer la chute/);
    expect(router.state.location.search).toMatchObject({ brouillon: draftKey, conversation: second });
    expect(enabled()).toBe(true);
    await choose(/^Préparer le décor/);
    expect(router.state.location.search).toMatchObject({ brouillon: draftKey, conversation: mainConversation });
    expect((await reopen()).getByText("Le décor est prêt.")).toBeTruthy();
    await choose(/^Préparer la chute/);
    await waitFor(() => expect(enabled()).toBe(true));
    expect((await reopen()).getByText("La chute est prête.")).toBeTruthy();
    await choose(/^Préparer le décor/);
    expect((await reopen()).getByText("Le décor est prêt.")).toBeTruthy();
    expect(enabled()).toBe(false);
    expect(agent.memories).toHaveLength(4);
    const recent = await menu();
    fireEvent.click(recent.getByRole("button", { name: "Renommer la conversation" }));
    expect(recent.getByRole("button", { name: "Par page" }).disabled).toBe(true);
    expect(recent.getByRole("button", { name: "Conversations archivées" }).disabled).toBe(true);
    const title = recent.getByRole("textbox", { name: "Titre de la conversation" });
    function typeTitle(value) {
      fireEvent.change(title, { target: { value } });
      fireEvent.keyUp(title, { key: "End" });
    }
    typeTitle("   ");
    expect(recent.getByRole("button", { name: "Enregistrer le titre" }).disabled).toBe(true);
    typeTitle("La jetée");
    await act(async () => fireEvent.click(recent.getByRole("button", { name: "Enregistrer le titre" })));
    expect(picker().textContent).toContain("La jetée");
    expect((await reopen()).getByText("Le décor est prêt.")).toBeTruthy();
    expect(picker().textContent).toContain("La jetée");
    await openDraft();
    expect(field().value).toBe("");
    expect(ui.queryByRole("button", { name: /Rôle de l’agent/ })).toBeNull();
    expect(agent.keys()).toHaveLength(2);
    await send("Fiche d’Iris");
    await waitFor(() => expect(agent.memories).toHaveLength(5));
    act(() => agent.finish(agent.keys()[2], "Iris est un hologramme bleu."));
    expect(picker().textContent).toMatch(/Fiche d’Iris.*Tout le projet/);
    typeMessage("Une idée pour Iris");
    act(() => {
      agent.setPending(main, "ready");
      agent.setPending(second, "approval");
    });
    expect(agents().textContent).toContain("Découpage à valider");
    const grouped = await menu();
    expect(grouped.getByRole("button", { name: /^Préparer la chute.*À valider/ })).toBeTruthy();
    expect(grouped.getByRole("button", { name: /^La jetée.*À appliquer/ })).toBeTruthy();
    fireEvent.click(grouped.getByRole("button", { name: "Par page" }));
    expect(grouped.getAllByRole("heading").map((el) => el.textContent)).toContain("Tout le projet");
    expect(grouped.getByRole("heading", { name: "Page 1" })).toBeTruthy();
    expect(grouped.getByText("À valider")).toBeTruthy();
    act(() => agent.setPending(second, "failed"));
    expect(grouped.getByRole("button", { name: /^Préparer la chute.*Erreur/ })).toBeTruthy();
    act(() => agent.setPending(second, "paused"));
    expect(grouped.getByRole("button", { name: /^Préparer la chute.*En pause/ })).toBeTruthy();
    act(() => agent.setPending(main, undefined));
    expect(grouped.queryByText("À appliquer")).toBeNull();

    async function archive(title) {
      await act(async () => fireEvent.click(grouped.getByRole("button", { name: `Archiver « ${title} »` })));
      expect(grouped.queryByRole("button", { name: `Archiver « ${title} »` })).toBeNull();
    }
    await archive("Préparer la chute");
    expect(picker().textContent).toContain("Fiche d’Iris");
    await archive("Fiche d’Iris");
    expect(picker().textContent).toContain("La jetée");
    await archive("La jetée");
    expect(within(picker()).getByText("Conversations archivées")).toBeTruthy();
    expect(ui.getByText(/Toutes les conversations sont archivées/)).toBeTruthy();
    expect(ui.queryByRole("textbox", { name: "Message à l’agent" })).toBeNull();
    const archived = grouped.getAllByRole("button", { name: /^Restaurer/ });
    expect(archived).toHaveLength(3);
    fireEvent.keyDown(ui.getByRole("dialog", { name: /Conversations archivées/ }), { key: "ArrowDown" });
    expect(document.activeElement).toBe(archived[0]);
    fireEvent.keyDown(archived[0], { key: "ArrowUp" });
    expect(document.activeElement).toBe(archived[2]);
    await act(async () => fireEvent.click(grouped.getByRole("button", { name: "Restaurer « Fiche d’Iris »" })));
    expect(field().value).toBe("Une idée pour Iris");
    const restored = await menu();
    expect(restored.queryByText("La jetée")).toBeNull();
    fireEvent.click(restored.getByRole("button", { name: "Conversations archivées" }));
    await restored.findByText("La jetée");
    expect(restored.getAllByRole("button", { name: /^Restaurer/ })).toHaveLength(2);
    fireEvent.click(restored.getByRole("button", { name: "Retour aux conversations" }));
    expect(restored.getByText("Fiche d’Iris")).toBeTruthy();
    fireEvent.keyDown(ui.getByRole("dialog", { name: /Conversations récentes/ }), { key: "ArrowDown" });
    expect(document.activeElement).toBe(restored.getByRole("button", { name: /^Fiche d’Iris/ }));
  }));
