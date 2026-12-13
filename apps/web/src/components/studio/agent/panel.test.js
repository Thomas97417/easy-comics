import { expect, test } from "bun:test";
import { ConvexProviderWithAuth } from "convex/react";
import { getFunctionName } from "convex/server";
import {
  RouterContextProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { act, cleanup, render } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement } from "react";

const env = {
  VITE_CONVEX_URL: "http://localhost:3210",
  VITE_CONVEX_SITE_URL: "http://localhost:3211",
};
const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
Object.assign(process.env, env);
const { default: AgentPanel } = await import("./panel");
for (const [key, value] of Object.entries(previous)) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

test("le champ de message suit la connexion à OpenRouter et l’état de la demande", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost:3001/atelier",
  });
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    HTMLElement: globalThis.HTMLElement,
  };
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
  });
  try {
    const root = createRootRoute();
    const routeTree = root.addChildren(
      ["/atelier", "/sign-in"].map((path) =>
        createRoute({
          path,
          getParentRoute: () => root,
        }),
      ),
    );
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/atelier"] }),
    });
    const editor = {
      ready: true,
      draftKey: "draft",
      selectedEntries: [],
      selectedLayers: [],
      page: { name: "Page 1" },
    };
    const responses = {
      "auth:getCurrentUser": { _id: "creator" },
      "agent/keys:connection": { connected: false },
      "agent/studio:get": { settings: defaultOptions, cards: [] },
      "agent/studio:messages": { page: [], isDone: true, continueCursor: "" },
    };
    const listeners = new Set();
    const client = {
      setAuth: (_, reportAuthenticated) => reportAuthenticated(true),
      clearAuth: () => {},
      watchQuery: (query) => ({
        localQueryResult: () => responses[getFunctionName(query)],
        onUpdate: (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      }),
    };
    let isAuthenticated = false;
    const fetchAccessToken = async () => "test";
    const useAuth = () => ({ isAuthenticated, isLoading: false, fetchAccessToken });
    const renderPanel = () =>
      createElement(
        RouterContextProvider,
        { router },
        createElement(ConvexProviderWithAuth, { client, useAuth }, createElement(AgentPanel, { editor })),
      );
    const { getByRole, queryByRole, getByText, rerender } = render(renderPanel());
    const message = { name: "Message à l’agent" };
    const connect = { name: "Connecter OpenRouter" };

    expect(getByRole("link", { name: "Se connecter à Trame" }).getAttribute("href")).toContain("/sign-in");
    expect(queryByRole("textbox", message)).toBeNull();

    isAuthenticated = true;
    rerender(renderPanel());
    expect(getByRole("button", connect)).toBeTruthy();
    expect(queryByRole("textbox", message)).toBeNull();
    expect(queryByRole("button", { name: "Modèles et réglages" })).toBeNull();

    function updateConversation(connected, page = [], active) {
      act(() => {
        responses["agent/keys:connection"] = { connected };
        responses["agent/studio:get"] = { ...responses["agent/studio:get"], active };
        responses["agent/studio:messages"] = { ...responses["agent/studio:messages"], page };
        for (const listener of listeners) listener();
      });
    }

    updateConversation(true);
    expect(getByRole("textbox", message).disabled).toBe(false);
    expect(queryByRole("button", connect)).toBeNull();
    const composer = getByRole("form", { name: "Écrire à l’agent" });
    const mode = getByRole("button", { name: "Mode d’application (Aperçu)" });
    const references = getByRole("button", { name: "Références (personnages et style)" });
    const models = getByRole("button", { name: "Modèles et réglages" });
    for (const action of [mode, references, models]) {
      expect(composer.contains(action)).toBe(true);
      expect(action.textContent).toBe("");
    }
    expect(models.getAttribute("aria-haspopup")).toBe("menu");

    const active = {
      _id: "active",
      status: "approval",
      settings: defaultOptions,
      text: "Génère un ciel étoilé",
      plan: JSON.stringify({
        message: "Une illustration en pleine page.",
        commands: [{ tool: "generateImage", pageId: "page", id: "sky", prompt: "Ciel étoilé" }],
      }),
      attachments: [],
      outputs: [],
      spent: 0,
      costKnown: true,
    };
    updateConversation(true, [active], active._id);
    expect(getByRole("textbox", message).disabled).toBe(false);
    expect(getByRole("button", { name: "Valider et générer 1 image" })).toBeTruthy();

    updateConversation(true, [{ ...active, status: "drawing" }], active._id);
    expect(queryByRole("textbox", message)).toBeNull();
    expect(getByRole("progressbar", { name: "Progression des illustrations" }).getAttribute("max")).toBe("1");
    expect(getByRole("button", { name: "Références (personnages et style)" })).toBeTruthy();

    updateConversation(false, [
      {
        _id: "turn",
        status: "answered",
        text: "Mon échange précédent",
        attachments: [],
        outputs: [],
        spent: 0,
        costKnown: true,
      },
    ]);
    expect(getByRole("button", connect)).toBeTruthy();
    expect(getByText("Mon échange précédent")).toBeTruthy();
    expect(queryByRole("textbox", message)).toBeNull();
  } finally {
    cleanup();
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
