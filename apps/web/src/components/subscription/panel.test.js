import { expect, test } from "bun:test";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { RouterContextProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
import { createElement, Fragment } from "react";
import { JSDOM } from "jsdom";
import { defaultOptionsByProvider } from "@my-better-t-app/backend/agent/models";

const env = { VITE_CONVEX_URL: "http://localhost:3210", VITE_CONVEX_SITE_URL: "http://localhost:3211" };
const saved = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
Object.assign(process.env, env);
const { SubscriptionPanel } = await import("./panel");
const { BillingContext } = await import("./access");
const { SubscriptionAccess } = await import("../studio/agent/subscription-access");
const { Approval } = await import("../studio/agent/storyboard-approval");
for (const [key, value] of Object.entries(saved)) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

function withSettings(view) {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:3001/settings" });
  const globals = { window, document: window.document, Element: window.Element, HTMLElement: window.HTMLElement };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  try {
    const root = createRootRoute();
    const router = createRouter({
      routeTree: root.addChildren([createRoute({ path: "/settings", getParentRoute: () => root })]),
      history: createMemoryHistory({ initialEntries: ["/settings"] }),
    });
    view((children) => createElement(RouterContextProvider, { router }, children));
  } finally {
    cleanup();
    window.close();
    Object.assign(globalThis, previous);
  }
}

const subscription = {
  tier: "pro", chat: 0, images: 20, resetsAt: Date.now() + 86400000, expiresAt: Date.now() + 172800000,
  chatAvailable: { "trame/flash": false, "trame/flash-lite": false },
  imageRates: { "trame/seedream": 10, "trame/nano-banana": 25 },
};

test("le retour du paiement attend Polar avant d’afficher les droits et les deux jauges", () => {
  withSettings((wrap) => {
    const data = {
      "billing/polar:offers": { portal: true, plans: [{ tier: "pro", amount: 1499, currency: "eur" }] },
      "agent/keys:connection": { billing: { enabled: true, subscription: null } },
    };
    const listeners = new Set();
    const client = {
      watchQuery: (query) => ({
        localQueryResult: () => data[getFunctionName(query)],
        onUpdate(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      }),
    };
    const update = (sub) => act(() => {
      data["agent/keys:connection"] = { billing: { enabled: true, subscription: sub } };
      for (const listener of listeners) listener();
    });
    const panel = (checkout) => wrap(createElement(ConvexProvider, { client },
      createElement(SubscriptionPanel, { ownerId: "alice", checkout })));
    const ui = render(panel(false));
    expect(ui.getByText(/14,99\s*€/)).toBeTruthy();
    expect(ui.getByRole("button", { name: "Choisir Trame Pro" })).toBeTruthy();
    ui.rerender(panel(true));
    expect(ui.getByRole("status").textContent).toContain("confirmation de Polar");
    expect(ui.queryByRole("progressbar")).toBeNull();
    update(subscription);
    expect(ui.getByRole("progressbar", { name: /Assistant/ }).value).toBe(0);
    expect(ui.getByRole("progressbar", { name: /Images/ }).value).toBe(20);
    expect(ui.getByRole("button", { name: "Gérer mon abonnement" })).toBeTruthy();
    expect(ui.getByText(/Limites réinitialisées/).dateTime).toBe(new Date(subscription.resetsAt).toISOString());
    update({ ...subscription, canceling: true, expiresAt: subscription.resetsAt - 1000 });
    expect(ui.getByText(/Fin de l’abonnement/)).toBeTruthy();
  });
});

test("une limite épuisée ne bloque que le modèle concerné et le changement de fournisseur est explicite", () => {
  withSettings((wrap) => {
    const settings = defaultOptionsByProvider.trame;
    const connections = { trame: true, openrouter: true };
    const edits = [];
    const view = (sub) => wrap(createElement(BillingContext.Provider, { value: { enabled: true, subscription: sub } },
      createElement(Fragment, null,
        createElement(SubscriptionAccess, { settings, connections, change: (patch) => edits.push(patch) }),
        createElement(Approval, { turn: { settings, plan: "{}", imageQuota: 8 }, connections, imageModel: settings.imageModel, count: 2 }),
      )));
    const ui = render(view(subscription));
    const generate = () => ui.getByRole("button", { name: "Valider et générer 2 images" });
    expect(ui.getByText("≈ 16 % de la limite images")).toBeTruthy();
    expect(generate().disabled).toBe(false);
    expect(edits).toHaveLength(0);
    fireEvent.click(ui.getByRole("button", { name: "Assistant via OpenRouter" }));
    expect(edits).toEqual([{ chatModel: defaultOptionsByProvider.openrouter.chatModel }]);
    ui.rerender(view({ ...subscription, images: 15, chat: 100, chatAvailable: { "trame/flash": true } }));
    expect(generate().disabled).toBe(true);
    expect(ui.getByText(/Capacité insuffisante/)).toBeTruthy();
    expect(edits).toHaveLength(1);
  });
});
