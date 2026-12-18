import { expect, spyOn, test } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { ConvexProviderWithAuth } from "convex/react";
import { getFunctionName } from "convex/server";
import { Link, RouterContextProvider, createMemoryHistory, createRootRoute, createRoute, createRouter, useLocation } from "@tanstack/react-router";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { maxNarrativeSummary } from "@my-better-t-app/backend/agent/narrative";
import { act, cleanup, fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement, useLayoutEffect, useState } from "react";
import { toast } from "@/components/ui/toast";
import { mainConversation } from "@/lib/comic/agent/notifications";
import { newPage, newText } from "@/lib/comic/model";
import { notificationLink } from "@/lib/comic/notifications";
import { AgentNotifications } from "./agent-notifications";
import { useAgentConversations } from "./use-agent-conversations";

function mockConversations(draftKey) {
  const listeners = new Set();
  const turns = new Map();
  const settingsByConversation = new Map();
  const read = [];
  const memories = [];
  let memory = [];
  let summaries = [{ title: "Conversation 1", working: false }];
  let recent = summaries;
  let archives = [];
  function update(conversationKey, update) {
    summaries = summaries.map((summary) => summary.conversationKey === conversationKey ? { ...summary, ...update } : summary);
  }
  function publish() {
    recent = summaries.filter((item) => item.archivedAt === undefined);
    archives = summaries.filter((item) => item.archivedAt !== undefined);
    listeners.forEach((listen) => listen());
  }
  const client = {
    setAuth: (_, reportAuthenticated) => reportAuthenticated(true),
    clearAuth: () => {},
    watchQuery: (query, { conversationKey, archived }) => ({
      localQueryResult: () => {
        const turn = turns.get(conversationKey);
        switch (getFunctionName(query)) {
          case "auth:getCurrentUser": return { _id: "creator" };
          case "agent/keys:connection": return { connected: true };
          case "agent/studio:conversations": return archived ? archives : recent;
          case "agent/studio:recentCompletions": return {
            ownerId: "creator",
            items: recent.flatMap(({ conversationKey, title, completion }) => completion ? [{
              ...completion, draftKey, conversationKey, title,
            }] : []),
          };
          case "agent/studio:get": return {
            archived: archives.some((item) => item.conversationKey === conversationKey),
            settings: settingsByConversation.get(conversationKey) ?? defaultOptions,
            cards: [], memory, active: turn?.status === "planning" ? turn._id : undefined,
          };
          case "agent/studio:messages": return { page: turn ? [turn] : [], isDone: true, continueCursor: "" };
        }
      },
      onUpdate: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    }),
    mutation: async (mutation, { conversationKey, requestId, text, completionId, narrative, summary, settings, title, role, pageId, context, archived }) => {
      switch (getFunctionName(mutation)) {
        case "agent/studio:configure":
          settingsByConversation.set(conversationKey, settings);
          update(conversationKey, { role: settings.role });
          break;
        case "agent/memory:correct":
          memory = [{ ...memory[0], summary, corrected: true }];
          break;
        case "agent/studio:createConversation":
          summaries = [...summaries, { conversationKey, title: title ?? `Conversation ${summaries.length + 1}`, working: false, role, pageId }];
          settingsByConversation.set(conversationKey, { ...defaultOptions, role });
          break;
        case "agent/studio:renameConversation":
          update(conversationKey, { title });
          break;
        case "agent/studio:setConversationArchived":
          update(conversationKey, { archivedAt: archived ? Date.now() : undefined, lastSelected: false });
          break;
        case "agent/studio:selectConversation":
          summaries = summaries.map((item) => ({ ...item, lastSelected: item.conversationKey === conversationKey }));
          break;
        case "agent/turns:send": {
          memories.push(narrative);
          turns.set(conversationKey, {
            _id: requestId, requestId, text, status: "planning", settings: defaultOptions,
            attachments: [], outputs: [], spent: 0, costKnown: true,
          });
          const item = summaries.find((summary) => summary.conversationKey === conversationKey);
          update(conversationKey, { title: text, working: true, pageId: item.pageId === null ? null : JSON.parse(context).active });
          break;
        }
        case "agent/studio:markCompletionRead": {
          const { completion } = summaries.find((summary) => summary.conversationKey === conversationKey);
          expect(completion.id).toBe(completionId);
          read.push(conversationKey);
          update(conversationKey, { completion: { ...completion, unread: false } });
          break;
        }
      }
      publish();
    },
  };
  return {
    client,
    memories,
    read,
    keys: () => summaries.map(({ conversationKey }) => conversationKey),
    setPending(conversationKey, pendingStatus) {
      update(conversationKey, { pendingStatus });
      publish();
    },
    finish(conversationKey, message) {
      const turn = turns.get(conversationKey);
      if (!memory.length && memories.at(-1)?.length) memory = [{ ...memories.at(-1)[0], summary: "Au port" }];
      turns.set(conversationKey, { ...turn, status: "answered", plan: JSON.stringify({ message, commands: [] }) });
      update(conversationKey, { working: false, completion: { id: turn._id, status: "answered", unread: true } });
      publish();
    },
  };
}

test("l’atelier garde les conversations actives et signale les réponses reçues hors du fil", async () => {
  const env = { VITE_CONVEX_URL: "http://localhost:3210", VITE_CONVEX_SITE_URL: "http://localhost:3211" };
  const previousEnv = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  const { StudioSidebar } = await import("./sidebar");
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost:3001/atelier", pretendToBeVisual: true,
  });
  // React DOM is imported before JSDOM and uses its change-event fallback.
  dom.window.HTMLElement.prototype.attachEvent = () => {};
  dom.window.HTMLElement.prototype.detachEvent = () => {};
  dom.window.PointerEvent ??= dom.window.MouseEvent;
  dom.window.HTMLCanvasElement.prototype.getContext = () => null;
  Object.defineProperty(dom.window.document, "fonts", { value: { load: async () => [] } });
  const globals = {
    window: dom.window, document: dom.window.document, Element: dom.window.Element, HTMLElement: dom.window.HTMLElement,
    FormData: dom.window.FormData,
    Node: dom.window.Node, getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
  };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  // Base UI is loaded before JSDOM and otherwise skips mounting the dialog portal.
  const layoutEffect = spyOn(effects, "useIsoLayoutEffect").mockImplementation(useLayoutEffect);
  const notifications = spyOn(toast, "add").mockImplementation(() => "toast");
  const draftKey = crypto.randomUUID();
  const agent = mockConversations(draftKey);
  const page = newPage("Page 1");
  page.layers.push({ ...newText(page, "bubble"), text: "Direction le port !" });
  const editor = {
    ready: true, draftKey, selectedEntries: [], selectedEntryIds: new Set(), selectedLayers: [],
    isPageProtected: () => false,
    page, comic: { title: "Test", pages: [page] },
  };
  const root = createRootRoute();
  const routeTree = root.addChildren(["/atelier", "/decouvrir"].map((path) => createRoute({
    path,
    getParentRoute: () => root,
  })));
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ["/atelier"] }) });
  const auth = { isAuthenticated: true, isLoading: false, fetchAccessToken: async () => "test" };

  function Sidebar({ conversation }) {
    const [agent, onMode] = useState(conversation !== undefined);
    const [open, setOpen] = useState(true);
    const agentConversations = useAgentConversations({
      draftKey, ready: true, agent, open, focus: conversation,
      onOpen: () => {
        onMode(true);
        setOpen(true);
      },
    });
    return createElement(StudioSidebar, {
      editor, agent, onMode, open, agentConversations, onClose: () => setOpen(false),
    });
  }

  function CurrentPage() {
    const { pathname, search } = useLocation();
    if (pathname === "/decouvrir") {
      const link = notificationLink({ kind: "agent", draftKey });
      return createElement("section", null,
        createElement("h1", null, "Découvrir"),
        createElement(Link, link, "Découpage à valider"),
      );
    }
    const conversation = search.conversation === mainConversation ? null : search.conversation;
    return createElement(Sidebar, { conversation });
  }

  try {
    await router.load();
    const ui = render(createElement(RouterContextProvider, { router },
      createElement(ConvexProviderWithAuth, { client: agent.client, useAuth: () => auth },
        createElement(AgentNotifications, null, createElement(CurrentPage)),
      ),
    ));
    const field = () => ui.getByRole("textbox", { name: "Message à l’agent" });
    const picker = () => ui.getByRole("button", { name: /Changer de conversation/ });
    const modes = () => within(ui.getByRole("group", { name: "Panneau de droite" }));
    const agents = () => modes().getByRole("button", { name: /^Agents IA/ });
    const properties = () => modes().getByRole("button", { name: "Propriétés" });
    async function menu() {
      fireEvent.click(picker());
      return within(await ui.findByRole("dialog", { name: /Conversations récentes/ }));
    }
    async function choose(name) {
      const list = await menu();
      await act(async () => fireEvent.click(list.getByRole("button", { name })));
    }
    async function createConversation() {
      const count = agent.keys().length;
      await act(async () => fireEvent.click(ui.getByRole("button", { name: "Nouvelle conversation" })));
      expect(ui.queryByRole("dialog")).toBeNull();
      expect(agent.keys()).toHaveLength(count + 1);
      expect(picker().textContent).toContain(`Conversation ${count + 1}`);
      expect(picker().textContent).toMatch(/Tout le projet.*Généraliste/);
      expect(field().value).toBe("");
    }
    function typeMessage(text) {
      const input = field();
      fireEvent.focusIn(input);
      fireEvent.change(input, { target: { value: text } });
      fireEvent.keyUp(input, { key: "End" });
    }
    async function send(text) {
      typeMessage(text);
      expect(ui.getByRole("button", { name: "Envoyer" }).disabled).toBe(false);
      await act(async () => fireEvent.keyDown(field(), { key: "Enter" }));
    }
    async function reopen() {
      await act(async () => router.navigate({ to: "/decouvrir" }));
      await act(async () => router.navigate({ to: "/atelier" }));
      fireEvent.click(ui.getByRole("button", { name: "Agents IA" }));
      return within(await ui.findByRole("article", { name: "Réponse de l’agent" }));
    }

    expect(properties().getAttribute("aria-pressed")).toBe("true");
    expect(agents().getAttribute("aria-pressed")).toBe("false");
    fireEvent.keyDown(properties(), { key: "ArrowRight" });
    expect(document.activeElement).toBe(agents());
    expect(properties().getAttribute("aria-pressed")).toBe("false");
    expect(agents().getAttribute("aria-pressed")).toBe("true");
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    const memory = () => ui.getByRole("button", { name: /Mémoire narrative/ });
    const quickToggle = () => ui.getByRole("switch", { name: "Inclure la mémoire narrative dans cette conversation" });
    const dialogToggle = () => ui.getByRole("switch", { name: "Inclure dans cette conversation" });
    expect(quickToggle().getAttribute("aria-checked")).toBe("true");
    fireEvent.click(quickToggle());
    expect(ui.queryByRole("dialog")).toBeNull();
    expect(memory().textContent).toContain("Désactivée");
    fireEvent.click(memory());
    await ui.findByText("Direction le port !");
    expect(dialogToggle().getAttribute("aria-checked")).toBe("false");
    fireEvent.click(dialogToggle());
    const edit = () => ui.findByRole("button", { name: "Modifier le résumé · Page 1" });
    const saveSummary = () => ui.getByRole("button", { name: "Enregistrer le résumé" });
    const summaryField = () => ui.getByRole("textbox", { name: "Résumé de la page" });
    function typeSummary(value) {
      const input = summaryField();
      fireEvent.focusIn(input);
      fireEvent.change(input, { target: { value } });
      fireEvent.keyUp(input, { key: "End" });
    }
    fireEvent.click(await edit());
    expect(summaryField().value).toBe("Direction le port !");
    expect(saveSummary().disabled).toBe(false);
    typeSummary("x".repeat(maxNarrativeSummary + 1));
    expect(saveSummary().disabled).toBe(true);
    typeSummary("  ");
    expect(saveSummary().disabled).toBe(true);
    fireEvent.click(ui.getByRole("button", { name: "Annuler" }));
    expect(ui.getByText("Extrait")).toBeTruthy();
    expect(dialogToggle().getAttribute("aria-checked")).toBe("true");
    fireEvent.click(ui.getByRole("button", { name: "Terminé" }));
    await ui.findByRole("button", { name: /Mémoire narrative.*1 page/ });
    expect(quickToggle().getAttribute("aria-checked")).toBe("true");
    fireEvent.click(quickToggle());
    await send("Préparer le décor");
    expect(agent.memories).toEqual([undefined]);
    expect(quickToggle().getAttribute("aria-checked")).toBe("false");
    typeMessage("Brouillon du décor");
    expect(agents().querySelector(".lucide-loader-circle")).toBeNull();
    expect(picker().querySelector(".lucide-loader-circle")).toBeTruthy();
    fireEvent.keyDown(agents(), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(properties());
    expect(agents().textContent).toContain("Génération en cours");
    fireEvent.click(agents());
    expect(field().value).toBe("Brouillon du décor");
    expect(ui.queryByRole("button", { name: "Envoyer" })).toBeNull();
    expect(ui.getByRole("button", { name: "Arrêter après cet appel" }).disabled).toBe(false);

    await createConversation();
    expect(quickToggle().getAttribute("aria-checked")).toBe("true");
    await send("Écrire le dialogue");
    await waitFor(() => expect(agent.memories[1]).toMatchObject([{ pageId: page.id, excerpt: "Direction le port !" }]));
    expect(picker().textContent).toMatch(/Écrire le dialogue.*Tout le projet.*Généraliste/);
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
    expect(document.activeElement).toBe(list.getByRole("button", { name: /Préparer le décor.*Page 1.*Généraliste.*Non lu/ }));
    expect(agent.read).toHaveLength(0);
    fireEvent.click(list.getByRole("button", { name: "Par page" }));
    expect(list.getAllByRole("heading", { name: "Page 1" })).toHaveLength(1);
    fireEvent.click(list.getByRole("button", { name: /Préparer le décor.*Non lu/ }));
    await waitFor(() => expect(field().value).toBe("Brouillon du décor"));
    expect(ui.getByRole("button", { name: "Envoyer" }).disabled).toBe(false);
    fireEvent.click(memory());
    fireEvent.click(await edit());
    expect(summaryField().value).toBe("Au port");
    expect(saveSummary().disabled).toBe(true);
    typeSummary("En route vers le port");
    fireEvent.click(saveSummary());
    await ui.findByText("En route vers le port");
    expect(ui.getByText("Votre résumé")).toBeTruthy();
    expect(dialogToggle().getAttribute("aria-checked")).toBe("false");
    fireEvent.click(ui.getByRole("button", { name: "Terminé" }));
    await ui.findByRole("textbox", { name: "Message à l’agent" });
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
    fireEvent.click(ui.getByRole("button", { name: "Propriétés" }));
    act(() => agent.finish(second, "Le dialogue est prêt."));
    expect(ui.getByRole("button", { name: "Agents IA Nouveau résultat" })).toBeTruthy();
    expect(notifications).toHaveBeenCalledTimes(2);
    expect(agent.read).toEqual([main]);
    fireEvent.click(ui.getByRole("button", { name: "Fermer le panneau de droite" }));
    act(() => notifications.mock.calls[1][0].actionProps.onClick());
    expect(ui.getByRole("complementary", { name: "Agents IA" }).classList.contains("flex")).toBe(true);
    expect(within(ui.getByRole("article", { name: "Réponse de l’agent" })).getByText("Le dialogue est prêt.")).toBeTruthy();

    fireEvent.click(quickToggle());
    await send("Réviser le dialogue");
    await waitFor(() => expect(agent.memories).toHaveLength(3));
    expect(agent.memories[2]).toBeUndefined();
    act(() => agent.finish(second, "Le dialogue est révisé."));
    expect(agent.read).toEqual([main, second, second]);
    expect(notifications).toHaveBeenCalledTimes(2);
    expect(ui.getByRole("button", { name: "Agents IA" })).toBeTruthy();

    await send("Préparer la chute");
    await waitFor(() => expect(agent.memories).toHaveLength(4));
    expect(agent.memories[3]).toBeUndefined();
    expect(quickToggle().getAttribute("aria-checked")).toBe("false");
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
    expect(agent.read).toEqual([main, second, second, second]);
    expect(quickToggle().getAttribute("aria-checked")).toBe("false");

    // Re-enable only the second conversation, then leave without sending another message.
    fireEvent.click(quickToggle());
    expect((await reopen()).getByText("La chute est prête.")).toBeTruthy();
    expect(quickToggle().getAttribute("aria-checked")).toBe("true");

    // An explicit link overrides the saved conversation and becomes the new selection.
    await act(async () => router.navigate({ to: "/decouvrir" }));
    await act(async () => fireEvent.click(ui.getByRole("link", { name: "Découpage à valider" })));
    expect(router.state.location.search).toMatchObject({ brouillon: draftKey, conversation: mainConversation });
    expect(within(await ui.findByRole("article", { name: "Réponse de l’agent" })).getByText("Le décor est prêt.")).toBeTruthy();
    expect(quickToggle().getAttribute("aria-checked")).toBe("false");
    await choose(/^Préparer la chute/);
    expect(router.state.location.search).toMatchObject({ brouillon: draftKey, conversation: second });
    expect(quickToggle().getAttribute("aria-checked")).toBe("true");
    await choose(/^Préparer le décor/);
    expect(router.state.location.search).toMatchObject({ brouillon: draftKey, conversation: mainConversation });
    expect((await reopen()).getByText("Le décor est prêt.")).toBeTruthy();
    await choose(/^Préparer la chute/);
    await waitFor(() => expect(quickToggle().getAttribute("aria-checked")).toBe("true"));
    expect((await reopen()).getByText("La chute est prête.")).toBeTruthy();
    await choose(/^Préparer le décor/);
    expect((await reopen()).getByText("Le décor est prêt.")).toBeTruthy();
    expect(quickToggle().getAttribute("aria-checked")).toBe("false");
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
    await createConversation();
    fireEvent.click(ui.getByRole("button", { name: "Rôle de l’agent · Généraliste" }));
    const writer = await ui.findByRole("menuitemradio", { name: /Scénariste/ });
    await act(async () => fireEvent.click(writer));
    await send("Fiche d’Iris");
    await waitFor(() => expect(agent.memories).toHaveLength(5));
    act(() => agent.finish(agent.keys()[2], "Iris est un hologramme bleu."));
    expect(picker().textContent).toMatch(/Fiche d’Iris.*Tout le projet.*Scénariste/);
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
  } finally {
    await act(async () => cleanup());
    layoutEffect.mockRestore();
    notifications.mockRestore();
    dom.window.close();
    Object.assign(globalThis, previous);
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
