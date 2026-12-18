import { expect, mock, test } from "bun:test";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { createElement } from "react";
import { getFunctionName } from "convex/server";
import { defaultOptionsByProvider } from "@my-better-t-app/backend/agent/models";
import { mount, project, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { AccountDropZone } from "./account-drop-zone";

setupProjectTabs();

const subscription = {
  tier: "pro", remaining: 64, usage: { chat: 8, images: 28 },
  resetsAt: Date.now() + 86400000, expiresAt: Date.now() + 172800000,
  chatAvailable: { "trame/flash": true, "trame/flash-lite": true },
  imageRates: { "trame/seedream": 10, "trame/nano-banana": 25 },
};

function query(value) {
  const listeners = new Set();
  return {
    localQueryResult: () => value,
    onUpdate(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(next) {
      value = next;
      for (const listener of listeners) listener();
    },
  };
}

async function setup({ sub = subscription, draft = false, working = false } = {}) {
  const saved = [];
  const settings = { ...defaultOptionsByProvider.trame, role: "writer", includeMemory: false };
  const thread = query({ settings, cards: [] });
  const conversationKey = crypto.randomUUID();
  const conversations = query(draft ? [{ implicit: true }] : [{ conversationKey, title: "Le phare", working }]);
  const connection = query({ gemini: true, connected: false, billing: { enabled: true, subscription: sub } });
  const { ui, button } = await mount(project, "/atelier", "L’orage", {
    queries: {
      "auth:getCurrentUser": query({ _id: "creator", name: "Camille" }),
      "agent/keys:connection": connection,
      "agent/studio:conversations": conversations,
      "agent/studio:get": thread,
      "agent/studio:messages": query({ page: [], isDone: true, continueCursor: "" }),
    },
    async mutation(reference, args) {
      saved.push([getFunctionName(reference), args]);
      thread.set({ ...thread.localQueryResult(), settings: args.settings });
    },
  });
  const account = await ui.findByRole("button", { name: /Camille/ });
  fireEvent.click(account);
  const popover = within(await ui.findByRole("dialog"));
  const click = (name) => fireEvent.click(popover.getByRole("button", { name }));
  return { ui, button, account, popover, click, saved, settings, conversationKey, connection };
}

test("le quota unique suit les dépenses et le choix d’une clé ne change que les images du fil actif", async () => {
  const { account, popover, click, saved, settings, conversationKey, connection } = await setup();
  const arcs = () => [...account.querySelectorAll("circle[pathLength]")].map((arc) => arc.getAttribute("stroke-dasharray"));
  expect(arcs()).toEqual(["64 100"]);
  expect(account.textContent).toContain("64 % restants");
  expect(popover.getByRole("progressbar", { name: /Quota Trame/ }).value).toBe(64);
  expect(popover.getByText(/Réinitialisation le/).dateTime).toBe(new Date(subscription.resetsAt).toISOString());
  const details = popover.getByRole("button", { name: /Détail de la consommation.*36 %/ });
  expect(details.getAttribute("aria-expanded")).toBe("false");
  expect(popover.queryByText("28 %")).toBeNull();
  fireEvent.click(details);
  expect(details.getAttribute("aria-expanded")).toBe("true");
  expect(popover.getByText("8 %")).toBeTruthy();
  expect(popover.getByText("28 %")).toBeTruthy();
  expect(popover.getAllByRole("progressbar")).toHaveLength(1);
  fireEvent.click(details);
  expect(details.getAttribute("aria-expanded")).toBe("false");
  click(/^Images.*Seedream/);
  expect(popover.getByRole("button", { name: /Nano Banana 3.*Studio requis/ }).disabled).toBe(true);
  click(/Nano Banana 2.1 · Clé personnelle Google Gemini/);
  await popover.findByRole("button", { name: /Images.*Ma clé Gemini/ });
  expect(saved).toEqual([["agent/studio:configure", expect.objectContaining({
    conversationKey, settings: { ...settings, imageModel: defaultOptionsByProvider.gemini.imageModel },
  })]]);
  await act(async () => connection.set({ gemini: true, billing: { enabled: true, subscription: {
    ...subscription, remaining: 0, usage: { chat: 72, images: 28 },
    chatAvailable: { "trame/flash": false, "trame/flash-lite": false },
  } } }));
  expect(arcs()).toEqual(["0 100"]);
  expect(popover.getByRole("status").textContent).toContain("Quota Trame épuisé");
  expect(saved).toHaveLength(1);
  click(/^Images.*Ma clé Gemini/);
  expect(popover.getByRole("button", { name: /Seedream.*Quota insuffisant/ }).disabled).toBe(true);
  await waitFor(() => expect(document.activeElement?.getAttribute("aria-label")).toBe("Retour au compte"));
  fireEvent.keyDown(document.activeElement, { key: "Escape" });
  expect(popover.getByText("Facturation de cette conversation")).toBeTruthy();
  await waitFor(() => expect(document.activeElement?.textContent).toMatch(/^Images.*Ma clé Gemini/));
});

test("avant le premier envoi, le compte et le chat partagent le même brouillon sans créer de conversation", async () => {
  const { ui, button, click, saved } = await setup({ draft: true });
  click(/^Assistant.*Claude/);
  click(/Gemini 3.8 Flash · Clé personnelle/);
  click("Fermer le compte");
  await waitFor(() => expect(ui.queryByRole("dialog")).toBeNull());
  fireEvent.click(button("Agents IA"));
  expect(await ui.findByText("Chat facturé via Google Gemini")).toBeTruthy();
  expect(ui.queryByRole("progressbar")).toBeNull();
  expect(saved).toEqual([]);
});

test("pendant la génération les sources sont visibles et verrouillées, sans faux quotas pour un compte gratuit", async () => {
  const { popover, account } = await setup({ sub: null, working: true });
  expect(account.textContent).toContain("Trame Gratuit");
  expect(popover.queryByRole("progressbar")).toBeNull();
  expect(popover.getByRole("button", { name: /Assistant.*Abonnement requis/ }).disabled).toBe(true);
  expect(popover.getByRole("button", { name: /Images.*Abonnement requis/ }).disabled).toBe(true);
});

test("un solde positif insuffisant bloque les modèles Trame concernés, jamais la clé personnelle", async () => {
  const { popover, click, saved, connection } = await setup({ sub: { ...subscription, remaining: 4, usage: { chat: 68, images: 28 } } });
  expect(popover.queryByRole("status")).toBeNull();
  expect(popover.getByRole("button", { name: /Assistant.*Claude/ }).textContent).not.toContain("insuffisant");
  click(/^Images.*Seedream/);
  expect(popover.getByRole("button", { name: /Seedream.*Quota insuffisant/ }).disabled).toBe(true);
  expect(popover.getByRole("button", { name: /Nano Banana 2.1 · Clé personnelle/ }).disabled).toBe(false);
  await act(async () => connection.set({ gemini: true, billing: { enabled: true, subscription: {
    ...subscription, remaining: 10, usage: { chat: 62, images: 28 }, tier: "studio", imageRates: { ...subscription.imageRates, "trame/nano-banana-3": 10 },
  } } }));
  expect(popover.getByRole("button", { name: /Seedream/ }).disabled).toBe(false);
  expect(popover.getByRole("button", { name: /Nano Banana 3/ }).disabled).toBe(false);
  expect(popover.getByRole("button", { name: /Nano Banana 2.1 · Abonnement/ }).disabled).toBe(true);
  expect(saved).toEqual([]);
});

test("le détail ouvert suit le coût des appels même si le solde ne permet plus aucune demande", async () => {
  const { popover, click, saved, connection } = await setup();
  click(/Détail de la consommation/);
  const update = (remaining, images) => act(async () => connection.set({
    gemini: true, billing: { enabled: true, subscription: {
      ...subscription, remaining, usage: { chat: 8, images },
      chatAvailable: { "trame/flash": false, "trame/flash-lite": false },
    } },
  }));
  await update(1, 91);
  expect(popover.getByText("91 %")).toBeTruthy();
  expect(popover.getByRole("progressbar").value).toBe(1);
  expect(popover.getByRole("status").textContent).toContain("Solde insuffisant");
  await update(0, 94);
  expect(popover.getByRole("progressbar").value).toBe(0);
  expect(popover.getByText(/Aucun supplément/)).toBeTruthy();
  expect(saved).toEqual([]);
});

test("en mode invité, le lien de connexion conserve le retour vers l’atelier", async () => {
  const { ui } = await mount(undefined, "/atelier?local=true");
  const link = await ui.findByRole("link", { name: "Se connecter à Trame" });
  expect(new URL(link.href).searchParams.get("retour")).toStartWith("/atelier");
  expect(ui.queryByRole("progressbar")).toBeNull();
});

test("le survol avec des fichiers propose l’import sur la barre et respecte la lecture seule", () => {
  const importImages = mock();
  const zone = (readOnly) => createElement(AccountDropZone, { readOnly, importImages }, "Compte");
  const ui = render(zone(false));
  const target = ui.getByText("Compte");
  const dataTransfer = { types: ["Files"], files: [new File(["img"], "test.png")] };
  fireEvent.dragOver(target, { dataTransfer });
  expect(ui.getByText("Déposer les images")).toBeTruthy();
  fireEvent.dragLeave(target);
  expect(ui.queryByText("Déposer les images")).toBeNull();
  fireEvent.drop(target, { dataTransfer });
  expect(importImages).toHaveBeenCalledWith(dataTransfer.files);
  ui.rerender(zone(true));
  fireEvent.dragOver(target, { dataTransfer });
  expect(ui.queryByText("Déposer les images")).toBeNull();
  fireEvent.drop(target, { dataTransfer });
  expect(importImages).toHaveBeenCalledTimes(1);
});
