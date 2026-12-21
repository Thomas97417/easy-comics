import { expect, test } from "bun:test";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { RouterContextProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react/pure";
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

const renewal = new Date(Date.now() + 31 * 86_400_000).setUTCHours(23, 30, 0, 0);
const subscription = {
  tier: "pro", remaining: 20, usage: { chat: 14, images: 66 },
  resetsAt: renewal, expiresAt: renewal,
  chatAvailable: { "trame/flash": false, "trame/flash-lite": false },
  imageRates: { "trame/seedream": 10, "trame/nano-banana": 25 },
};

test("le retour du paiement attend Polar avant d’afficher les droits et le quota partagé", () => {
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
      data["agent/keys:connection"] = { billing: { enabled: true, studioMultiplier: 3.6, subscription: sub } };
      for (const listener of listeners) listener();
    });
    const panel = (checkout) => wrap(createElement(ConvexProvider, { client },
      createElement(SubscriptionPanel, { ownerId: "alice", checkout })));
    const ui = render(panel(false));
    expect(ui.getByText(/14,99\s*€/)).toBeTruthy();
    expect(ui.getByRole("button", { name: "Choisir Trame Pro" })).toBeTruthy();
    ui.rerender(panel(true));
    expect(ui.getByRole("status").textContent).toContain("confirmation de Polar");
    expect(ui.queryByRole("region", { name: "Offres mensuelles" })).toBeNull();
    expect(ui.queryByRole("table")).toBeNull();
    expect(ui.queryByRole("progressbar")).toBeNull();
    update(subscription);
    expect(ui.getByRole("heading", { name: "Trame Pro" })).toBeTruthy();
    expect(ui.getByText(/Prochaine échéance/).textContent)
      .toContain(new Date(renewal).toLocaleDateString("fr-FR", { dateStyle: "long" }));
    expect(ui.getAllByRole("progressbar")).toHaveLength(1);
    expect(ui.getByRole("progressbar", { name: "Quota Trame mensuel restant" }).value).toBe(20);
    expect(ui.getByRole("status").textContent).toBe("Dernier quart du quota");
    expect(ui.getByRole("button", { name: "Gérer mon abonnement" })).toBeTruthy();
    expect(ui.getByRole("button", { name: "Passer à Trame Studio" })).toBeTruthy();
    const upgrade = ui.getByRole("region", { name: "Découvrir Trame Studio" });
    expect(within(upgrade).getByText("3,6 fois le quota mensuel de Pro")).toBeTruthy();
    expect(within(upgrade).getByText("Claude Sonnet 5.5")).toBeTruthy();
    expect(ui.getByRole("table", { name: /Scénario et dialogues · Trame Pro/ })).toBeTruthy();
    expect(within(upgrade).getByRole("table", { name: /Illustration et retouche · Trame Studio/ })).toBeTruthy();
    expect(ui.getByText(/Réinitialisation le/).dateTime).toBe(new Date(subscription.resetsAt).toISOString());
    update({ ...subscription, canceling: true });
    expect(ui.getByText(/Fin de l’abonnement/).dateTime).toBe(new Date(renewal).toISOString());
    expect(ui.queryByText(/Réinitialisation le/)).toBeNull();
    const next = renewal + 28 * 86_400_000;
    update({ ...subscription, remaining: 100, usage: { chat: 0, images: 0 }, expiresAt: next, resetsAt: next });
    expect(ui.getByRole("progressbar").value).toBe(100);
    expect(ui.queryByRole("status")).toBeNull();
    expect(ui.getByText(/Réinitialisation le/).dateTime).toBe(new Date(next).toISOString());
    update({ ...subscription, tier: "studio" });
    expect(ui.getByRole("heading", { name: "Trame Studio" })).toBeTruthy();
    expect(ui.getAllByRole("table", { name: /Trame Studio/ })).toHaveLength(2);
    expect(ui.queryByRole("cell", { name: "Réservé à Trame Studio" })).toBeNull();
    expect(ui.queryByRole("button", { name: "Passer à Trame Studio" })).toBeNull();
    expect(ui.queryByRole("button", { name: /Choisir Trame/ })).toBeNull();
  });
});

test("Pro et Studio précèdent l’accès gratuit et le choix de Studio ouvre uniquement son paiement", () => {
  withSettings((wrap) => {
    const plans = [
      { tier: "pro", amount: 1299, currency: "eur" },
      { tier: "studio", amount: 4299, currency: "eur" },
    ];
    const data = {
      "billing/polar:offers": { plans, portal: true },
      "agent/keys:connection": { billing: { enabled: true, studioMultiplier: 3.6, subscription: null } },
    };
    const calls = [];
    const client = {
      watchQuery: (query) => ({ localQueryResult: () => data[getFunctionName(query)], onUpdate: () => () => {} }),
      action: (fn, args) => {
        calls.push([getFunctionName(fn), args]);
        return new Promise(() => {});
      },
    };
    const ui = render(wrap(createElement(ConvexProvider, { client },
      createElement(SubscriptionPanel, { ownerId: "alice" }))));
    expect(ui.getAllByRole("heading").map((h) => h.getAttribute("aria-label") ?? h.textContent))
      .toEqual(["Trame Pro", "Trame Studio", "Trame Gratuit"]);
    expect(ui.getByText(/12,99\s*€/)).toBeTruthy();
    expect(ui.getByText(/42,99\s*€/)).toBeTruthy();
    expect(ui.getByText("×3,6")).toBeTruthy();
    expect(ui.getByText(/à chaque renouvellement mensuel/)).toBeTruthy();
    fireEvent.click(ui.getByRole("button", { name: "Comment fonctionne le quota Trame ?" }));
    expect(ui.getByText(/sans report du solde précédent/)).toBeTruthy();
    const [proCard, studioCard] = ui.getAllByRole("article");
    expect(ui.getAllByRole("table")).toHaveLength(4);
    expect(proCard.textContent).toContain("4 modèles inclus sans clé API");
    expect(studioCard.textContent).toContain("8 modèles inclus dont 4 modèles avancés");
    for (const [section, models] of [
      ["Scénario et dialogues", ["Claude Haiku 5.5", "Gemini 3.8 Flash", "Claude Sonnet 5.5", "Gemini 4 Hydrogen"]],
      ["Illustration et retouche", ["Seedream 5.0 Flash", "Nano Banana 2.1", "Nano Banana 3", "GPT Image 2.6 Sunburst"]],
    ]) {
      const pro = within(proCard).getByRole("table", { name: section + " · Trame Pro" });
      const studio = within(studioCard).getByRole("table", { name: section + " · Trame Studio" });
      for (const table of [pro, studio]) {
        expect(within(table).getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(models);
      }
      expect(within(pro).getAllByRole("cell").map((cell) => cell.textContent))
        .toEqual(["Inclus", "Inclus", "Réservé à Trame Studio", "Réservé à Trame Studio"]);
      expect(within(studio).getAllByRole("cell", { name: "Inclus" })).toHaveLength(4);
    }
    expect(ui.getByRole("link", { name: /Gérer mes fournisseurs/ }).getAttribute("href")).toBe("/settings?section=security");
    const studio = ui.getByRole("button", { name: "Choisir Trame Studio" });
    fireEvent.click(studio);
    expect(calls).toEqual([["billing/polar:redirect", { destination: "studio" }]]);
    expect(studio.getAttribute("aria-busy")).toBe("true");
    expect(ui.getByRole("button", { name: "Choisir Trame Pro" }).disabled).toBe(true);
    expect(ui.getByRole("button", { name: "Ouvrir le portail Polar" }).disabled).toBe(true);
  });
});

test("après un passage à Pro, l’agent bloque le dessin Studio et propose de conserver le chat personnel", () => {
  withSettings((wrap) => {
    const settings = { ...defaultOptionsByProvider.openrouter, imageModel: "trame/sunburst" };
    const connections = { trame: true, openrouter: true };
    const edits = [];
    const ui = render(wrap(createElement(BillingContext.Provider, { value: { enabled: true, subscription } },
      createElement(Fragment, null,
        createElement(SubscriptionAccess, { settings, connections, change: (patch) => edits.push(patch) }),
        createElement(Approval, { turn: { settings, plan: "{}" }, connections, imageModel: settings.imageModel, count: 1 }),
      ))));
    expect(ui.getByText("Trame Studio requis")).toBeTruthy();
    expect(ui.getByRole("button", { name: "Générer 1 image" }).disabled).toBe(true);
    fireEvent.click(ui.getByRole("button", { name: "Utiliser les modèles Pro" }));
    expect(edits).toEqual([{ imageModel: "trame/seedream" }]);
  });
});

test("le lot est comparé au solde commun et le changement de fournisseur reste explicite", () => {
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
    const generate = () => ui.getByRole("button", { name: "Générer 2 images" });
    expect(ui.getByText("≈ 16 % du quota Trame")).toBeTruthy();
    expect(generate().disabled).toBe(false);
    expect(ui.getByText(/Il resterait environ 4 %/)).toBeTruthy();
    expect(edits).toHaveLength(0);
    fireEvent.click(ui.getByRole("button", { name: "Assistant via OpenRouter" }));
    expect(edits).toEqual([{ chatModel: defaultOptionsByProvider.openrouter.chatModel }]);
    ui.rerender(view({ ...subscription, remaining: 15, usage: { chat: 19, images: 66 }, chatAvailable: { [settings.chatModel]: true } }));
    expect(generate().disabled).toBe(true);
    expect(ui.getByText(/Quota Trame insuffisant/)).toBeTruthy();
    expect(edits).toHaveLength(1);
  });
});

test("Studio peut recharger au prix Polar et attend la confirmation de la commande", () => {
  withSettings((wrap) => {
    const packs = [
      { size: "small", amount: 899, currency: "eur", percent: 100 * 2.5 / 18 },
      { size: "medium", amount: 1599, currency: "eur", percent: 100 * 5 / 18 },
      { size: "large", amount: 2999, currency: "eur", percent: 100 * 10 / 18 },
    ];
    const data = {
      "billing/polar:offers": { plans: [], portal: true },
      "agent/keys:connection": { billing: { enabled: true, subscription: {
        ...subscription, tier: "studio", packs, remaining: 100, usage: { chat: 0, images: 0 },
      } } },
      "billing/orders:receipt": { size: "medium", paid: false, refunded: false },
      "billing/orders:history": {
        page: [{ id: "one", size: "medium", amount: 1250, currency: "eur", paidAt: Date.now(),
          expiresAt: renewal, remaining: 75, refund: "partial" }],
        isDone: true, continueCursor: "",
      },
    };
    const calls = [];
    const listeners = new Set();
    const client = {
      watchQuery: (query) => ({
        localQueryResult: () => data[getFunctionName(query)],
        onUpdate(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      }),
      action: (fn, args) => {
        calls.push([getFunctionName(fn), args]);
        return new Promise(() => {});
      },
    };
    const ui = render(wrap(createElement(ConvexProvider, { client },
      createElement(SubscriptionPanel, { ownerId: "alice", recharge: "checkout" }))));
    expect(ui.getByText("+27,8 %")).toBeTruthy();
    const recommended = ui.getByRole("button", { description: "Recommandée" });
    expect(recommended).toBe(ui.getByRole("button", { name: /Acheter la Recharge M pour 15,99\s*€/ }));
    expect(within(ui.getByText("Recommandée").closest("article")).getByRole("heading").textContent).toBe("Recharge M");
    expect(ui.getByText("90 jours")).toBeTruthy();
    expect(ui.getByRole("status").textContent).toContain("en attente");
    act(() => {
      data["billing/orders:receipt"] = { size: "medium", paid: true, refunded: false };
      for (const listener of listeners) listener();
    });
    expect(ui.getByRole("status").textContent).toContain("Recharge M confirmée");
    fireEvent.click(ui.getByRole("button", { name: "Historique des recharges" }));
    expect(ui.getByText("Remboursement partiel")).toBeTruthy();
    expect(ui.getByText("75 % restants")).toBeTruthy();
    fireEvent.click(recommended);
    expect(calls).toEqual([["billing/orders:checkout", { size: "medium" }]]);
  });
});

test("l’achat d’une recharge débloque la génération en attente sans changer de modèle", () => {
  withSettings((wrap) => {
    const settings = defaultOptionsByProvider.trame;
    const view = (available) => wrap(createElement(BillingContext.Provider, { value: { enabled: true, subscription: {
      ...subscription, remaining: 0, available, packs: [{ size: "small" }],
      topup: available ? { equivalent: available } : undefined,
    } } }, createElement(Approval, {
      turn: { settings, plan: "{}", imageQuota: 8 }, connections: { trame: true }, imageModel: settings.imageModel, count: 2,
    })));
    const ui = render(view(0));
    const generate = () => ui.getByRole("button", { name: "Générer 2 images" });
    expect(generate().disabled).toBe(true);
    expect(ui.getByRole("link", { name: /Acheter une recharge/ })).toBeTruthy();
    ui.rerender(view(20));
    expect(generate().disabled).toBe(false);
    expect(ui.queryByRole("link", { name: /Acheter une recharge/ })).toBeNull();
    expect(ui.getByText(/recharges comprises · 4 %/)).toBeTruthy();
  });
});
