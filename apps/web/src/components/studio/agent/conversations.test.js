import { expect, spyOn, test } from "bun:test";
import { ConvexProviderWithAuth } from "convex/react";
import { getFunctionName } from "convex/server";
import { RouterContextProvider, createMemoryHistory, createRootRoute, createRouter } from "@tanstack/react-router";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { act, cleanup, fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement, useState } from "react";
import { toast } from "sonner";
import { newPage } from "@/lib/comic/model";

function mockConversations() {
  const listeners = new Set();
  const turns = new Map();
  const read = [];
  let summaries = [{ title: "Conversation 1", working: false }];
  function update(conversationKey, update) {
    summaries = summaries.map((summary) => summary.conversationKey === conversationKey ? { ...summary, ...update } : summary);
  }
  const publish = () => listeners.forEach((listen) => listen());
  const client = {
    setAuth: (_, reportAuthenticated) => reportAuthenticated(true),
    clearAuth: () => {},
    watchQuery: (query, { conversationKey }) => ({
      localQueryResult: () => {
        const turn = turns.get(conversationKey);
        switch (getFunctionName(query)) {
          case "auth:getCurrentUser": return { _id: "creator" };
          case "agent/keys:connection": return { connected: true };
          case "agent/studio:conversations": return summaries;
          case "agent/studio:get": return { settings: defaultOptions, cards: [], active: turn?.status === "planning" ? turn._id : undefined };
          case "agent/studio:messages": return { page: turn ? [turn] : [], isDone: true, continueCursor: "" };
        }
      },
      onUpdate: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    }),
    mutation: async (mutation, { conversationKey, requestId, text, completionId }) => {
      switch (getFunctionName(mutation)) {
        case "agent/studio:createConversation":
          summaries = [...summaries, { conversationKey, title: "Conversation 2", working: false }];
          break;
        case "agent/turns:send":
          turns.set(conversationKey, {
            _id: requestId, requestId, text, status: "planning", settings: defaultOptions,
            attachments: [], outputs: [], spent: 0, costKnown: true,
          });
          update(conversationKey, { title: text, working: true });
          break;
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
    read,
    keys: () => summaries.map(({ conversationKey }) => conversationKey),
    finish(conversationKey, message) {
      const turn = turns.get(conversationKey);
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
  const globals = {
    window: dom.window, document: dom.window.document, Element: dom.window.Element, HTMLElement: dom.window.HTMLElement,
    Node: dom.window.Node, getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
  };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  const notifications = spyOn(toast, "info").mockImplementation(() => "toast");
  const agent = mockConversations();
  const page = newPage("Page 1");
  const editor = {
    ready: true, draftKey: crypto.randomUUID(), selectedEntries: [], selectedEntryIds: new Set(), selectedLayers: [],
    page, comic: { title: "Test", pages: [page] },
  };
  const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: ["/atelier"] }) });
  const auth = { isAuthenticated: true, isLoading: false, fetchAccessToken: async () => "test" };

  function Sidebar() {
    const [agent, onMode] = useState(false);
    const [open, setOpen] = useState(true);
    return createElement(StudioSidebar, { editor, agent, onMode, open, onOpen: () => setOpen(true), onClose: () => setOpen(false) });
  }

  try {
    const ui = render(createElement(RouterContextProvider, { router },
      createElement(ConvexProviderWithAuth, { client: agent.client, useAuth: () => auth }, createElement(Sidebar)),
    ));
    const field = () => ui.getByRole("textbox", { name: "Message à l’agent" });
    function typeMessage(text) {
      const input = field();
      fireEvent.focusIn(input);
      fireEvent.change(input, { target: { value: text } });
      fireEvent.keyUp(input, { key: "End" });
    }
    async function send(text) {
      typeMessage(text);
      expect(ui.getByRole("button", { name: "Envoyer" }).disabled).toBe(false);
      await act(async () => fireEvent.submit(ui.getByRole("form", { name: "Écrire à l’agent" })));
    }

    fireEvent.click(ui.getByRole("button", { name: "Agents IA" }));
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    await send("Préparer le décor");
    typeMessage("Brouillon du décor");
    expect(ui.getByRole("button", { name: "Envoyer" }).disabled).toBe(true);

    await act(async () => fireEvent.click(ui.getByRole("button", { name: "Nouvelle conversation" })));
    expect(field().value).toBe("");
    await send("Écrire le dialogue");
    expect(within(ui.getByRole("article", { name: "Votre message" })).getByText("Écrire le dialogue")).toBeTruthy();

    const [main, second] = agent.keys();
    act(() => agent.finish(main, "Le décor est prêt."));
    expect(notifications).toHaveBeenCalledTimes(1);
    expect(notifications.mock.calls[0][1].description).toBe("Préparer le décor");
    const unreadConversation = ui.getByRole("button", { name: /Préparer le décor.*Nouveau résultat/ });
    fireEvent.click(unreadConversation);
    await waitFor(() => expect(field().value).toBe("Brouillon du décor"));
    expect(within(ui.getByRole("article", { name: "Réponse de l’agent" })).getByText("Le décor est prêt.")).toBeTruthy();
    expect(agent.read).toEqual([main]);

    fireEvent.click(ui.getByRole("button", { name: /Écrire le dialogue.*En cours/ }));
    fireEvent.click(ui.getByRole("button", { name: "Propriétés" }));
    act(() => agent.finish(second, "Le dialogue est prêt."));
    expect(ui.getByRole("button", { name: "Agents IA Nouveau résultat" })).toBeTruthy();
    expect(notifications).toHaveBeenCalledTimes(2);
    expect(agent.read).toEqual([main]);
    fireEvent.click(ui.getByRole("button", { name: "Fermer le panneau de droite" }));
    act(() => notifications.mock.calls[1][1].action.onClick());
    expect(ui.getByRole("complementary", { name: "Agents IA" }).classList.contains("flex")).toBe(true);
    expect(within(ui.getByRole("article", { name: "Réponse de l’agent" })).getByText("Le dialogue est prêt.")).toBeTruthy();

    await send("Réviser le dialogue");
    act(() => agent.finish(second, "Le dialogue est révisé."));
    expect(agent.read).toEqual([main, second, second]);
    expect(notifications).toHaveBeenCalledTimes(2);
    expect(ui.getByRole("button", { name: "Agents IA" })).toBeTruthy();
  } finally {
    cleanup();
    notifications.mockRestore();
    dom.window.close();
    Object.assign(globalThis, previous);
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
