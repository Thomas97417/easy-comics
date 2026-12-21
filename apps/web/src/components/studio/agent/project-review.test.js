import { expect, spyOn, test } from "bun:test";
import { cleanup, fireEvent, render, within } from "@testing-library/react/pure";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterContextProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { ConvexProviderWithAuth } from "convex/react";
import { getFunctionName } from "convex/server";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { newPage, newPanel } from "@/lib/comic/model";

function readyConversation(id, page, name, createdAt) {
  const conversationKey = crypto.randomUUID();
  const added = { id: "suite", name, width: 900, height: 1200 };
  const layerId = page.layers[0].id;
  const commands = [
    { tool: "updateLayer", pageId: page.id, id: layerId, patch: { fill: "#582535" } },
    { tool: "createPage", pageId: added.id, name, width: added.width, height: added.height },
  ];
  return {
    summary: { title: `Fil ${name}`, conversationKey, working: false,
      proposal: { id, pageIds: [page.id], newPages: [added], modifiedLayers: { pageId: page.id, ids: [layerId] }, createdAt } },
    turn: {
      _id: id, requestId: id, status: "ready", settings: defaultOptions, text: `Préparer ${name}`,
      scope: { active: page.id, selection: [layerId] }, outputs: [], attachments: [], spent: 0, costKnown: true,
      plan: JSON.stringify({ message: `Proposition ${name}`, commands }),
    },
  };
}

function mockProjectAgent(conversations) {
  const listeners = new Set();
  const histories = new Set();
  const finished = [];
  const client = {
    setAuth: (_, ready) => ready(true),
    clearAuth: () => {},
    action: async () => null,
    watchQuery(reference, { conversationKey }) {
      const name = getFunctionName(reference);
      return {
        onUpdate(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        localQueryResult() {
          const turn = conversations.find(({ summary }) => summary.conversationKey === conversationKey)?.turn;
          switch (name) {
            case "auth:getCurrentUser": return { _id: "creator" };
            case "agent/keys:connection": return { connected: true };
            case "agent/studio:conversations": return [{ title: "Conversation 1", working: false }, ...conversations.map(({ summary }) => summary)];
            case "agent/studio:get": return { settings: defaultOptions, cards: [], active: turn?.status === "ready" ? turn._id : undefined };
            case "agent/studio:messages":
              histories.add(conversationKey);
              return { page: turn ? [turn] : [], isDone: true, continueCursor: "" };
          }
        },
      };
    },
    async mutation(reference, args) {
      if (getFunctionName(reference) !== "agent/turns:finish") return;
      const index = conversations.findIndex(({ turn }) => turn._id === args.id);
      const { summary, turn } = conversations[index];
      conversations[index] = { summary: { ...summary, proposal: undefined }, turn: { ...turn, status: "applied" } };
      finished.push(args);
      for (const listener of listeners) listener();
    },
  };
  return { client, histories, finished };
}

test("l’atelier affiche les propositions des fils jamais ouverts et prévisualise la bonne page", async () => {
  const env = { VITE_CONVEX_URL: "http://localhost:3210", VITE_CONVEX_SITE_URL: "http://localhost:3211" };
  const previousEnv = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  const { ComicStudio } = await import("../comic-studio");
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost:3001/atelier", pretendToBeVisual: true,
  });
  const globals = {
    window: dom.window, document: dom.window.document, Node: dom.window.Node,
    Element: dom.window.Element, HTMLElement: dom.window.HTMLElement,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
    ResizeObserver: class { observe() {} disconnect() {} },
  };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  dom.window.HTMLCanvasElement.prototype.getContext = () => null;
  Object.defineProperty(dom.window.document, "fonts", { value: { load: async () => [] } });
  const requests = spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(null));
  const first = newPage("Ouverture");
  const second = newPage("Interlude");
  first.layers = [{ ...newPanel(first), name: "Case d’ouverture" }];
  second.layers = [{ ...newPanel(second), name: "Case d’interlude" }];
  const initialDraft = { comic: { title: "Un voyage", pages: [first, second] }, draftKey: crypto.randomUUID() };
  const opening = readyConversation("first", first, "La suite", 1);
  const ending = readyConversation("second", second, "L’épilogue", 2);
  const agent = mockProjectAgent([opening, ending]);
  const auth = { isAuthenticated: true, isLoading: false, fetchAccessToken: async () => "test" };
  const root = createRootRoute();
  const atelier = createRoute({ path: "/atelier", getParentRoute: () => root });
  const router = createRouter({ routeTree: root.addChildren([atelier]), history: createMemoryHistory({ initialEntries: ["/atelier"] }) });

  try {
    await router.load();
    const ui = render(createElement(RouterContextProvider, { router },
      createElement(ConvexProviderWithAuth, { client: agent.client, useAuth: () => auth },
        createElement(QueryClientProvider, { client: new QueryClient() }, createElement(ComicStudio, { initialDraft })),
      ),
    ));
    const pages = within(ui.getByRole("list", { name: "Pages" }));
    const canvas = within(ui.getByRole("main", { name: "Canevas" }));
    expect(await pages.findByRole("button", { name: /Ouverture.*À valider/ })).toBeTruthy();
    expect(pages.getByRole("button", { name: /Interlude.*À valider/ })).toBeTruthy();
    expect(pages.getByRole("button", { name: "La suite Nouvelle page" })).toBeTruthy();
    expect(pages.getByRole("button", { name: "L’épilogue Nouvelle page" })).toBeTruthy();
    const layers = within(ui.getByRole("list", { name: "Calques" }));
    expect(layers.getByRole("button", { name: "Case d’ouverture Modifications À valider" }).disabled).toBe(true);
    expect([...agent.histories]).toEqual([]);
    expect(canvas.queryByRole("group", { name: "Aperçu de la proposition" })).toBeNull();

    fireEvent.click(canvas.getByRole("button", { name: "Voir sur le canevas" }));
    expect(await canvas.findByRole("group", { name: "Aperçu de la proposition" })).toBeTruthy();
    expect(canvas.getByRole("img", { name: "Planche Ouverture" })).toBeTruthy();
    expect([...agent.histories]).toEqual([opening.summary.conversationKey]);
    expect(canvas.queryByRole("button", { name: "Masquer les modifications" })).toBeNull();

    fireEvent.click(pages.getByRole("button", { name: "L’épilogue Nouvelle page" }));
    expect(await canvas.findByRole("img", { name: "Planche L’épilogue" })).toBeTruthy();
    const preview = within(canvas.getByRole("group", { name: "Aperçu de la proposition" }));
    expect(preview.getByRole("button", { name: "Examiner les changements" })).toBeTruthy();
    expect(preview.queryByRole("button", { name: "Appliquer" })).toBeNull();
    fireEvent.click(preview.getByRole("button", { name: "Agent IA" }));
    const reply = within(ui.getByRole("article", { name: "Réponse de l’agent" }));
    fireEvent.click(reply.getByRole("button", { name: "Appliquer" }));
    expect(await pages.findByRole("button", { name: /L’épilogue.*calque/ })).toBeTruthy();
    expect(pages.queryByRole("button", { name: /Interlude.*À valider/ })).toBeNull();
    expect(pages.getByRole("button", { name: /Ouverture.*À valider/ })).toBeTruthy();
    expect(pages.getByRole("button", { name: "La suite Nouvelle page" })).toBeTruthy();
    expect(agent.finished).toEqual([{ id: ending.turn._id, applied: true }]);
  } finally {
    cleanup();
    requests.mockRestore();
    dom.window.close();
    Object.assign(globalThis, previous);
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
