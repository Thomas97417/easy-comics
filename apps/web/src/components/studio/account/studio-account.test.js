import { expect, mock, test } from "bun:test";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { createElement } from "react";
import { getFunctionName } from "convex/server";
import { defaultOptionsByProvider } from "@my-better-t-app/backend/agent/models";
import { mount, project, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { AccountDropZone } from "./account-drop-zone";

setupProjectTabs();

const subscription = {
  tier: "pro", chat: 72, images: 38, resetsAt: Date.now() + 86400000, expiresAt: Date.now() + 172800000,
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

test("les anneaux suivent les quotas du compte et le choix d’une clé ne change que les images du fil actif", async () => {
  const { account, popover, click, saved, settings, conversationKey, connection } = await setup();
  const arcs = () => [...account.querySelectorAll("circle[pathLength]")].map((arc) => arc.getAttribute("stroke-dasharray"));
  expect(arcs()).toEqual(["72 100", "38 100"]);
  expect(popover.getByRole("progressbar", { name: /Images/ }).value).toBe(38);
  expect(popover.getByText(/Limites réinitialisées/).dateTime).toBe(new Date(subscription.resetsAt).toISOString());
  const imageProgress = popover.getByRole("progressbar", { name: /Images/ });
  fireEvent.pointerOver(imageProgress);
  expect(account.querySelector("circle[stroke-width='4.7']").getAttribute("stroke-dasharray")).toBe("38 100");
  fireEvent.pointerOut(imageProgress);
  expect(account.querySelector("circle[stroke-width='4.7']")).toBeNull();
  click(/^Images.*Seedream/);
  expect(popover.getByRole("button", { name: /Nano Banana 3.*Studio requis/ }).disabled).toBe(true);
  click(/Nano Banana 2.1 · Clé personnelle Google Gemini/);
  await popover.findByRole("button", { name: /Images.*Ma clé Gemini/ });
  expect(saved).toEqual([["agent/studio:configure", expect.objectContaining({
    conversationKey, settings: { ...settings, imageModel: defaultOptionsByProvider.gemini.imageModel },
  })]]);
  await act(async () => connection.set({ gemini: true, billing: { enabled: true, subscription: { ...subscription, images: 0 } } }));
  expect(arcs()).toEqual(["72 100", "0 100"]);
  expect(popover.getByRole("status").textContent).toContain("Limite Images atteinte");
  expect(saved).toHaveLength(1);
  click(/^Images.*Ma clé Gemini/);
  expect(popover.getByRole("button", { name: /Seedream.*Limite insuffisante/ }).disabled).toBe(true);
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
  expect(ui.queryByRole("progressbar", { name: /Assistant/ })).toBeNull();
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
  const { popover, click, saved, connection } = await setup({ sub: { ...subscription, images: 4 } });
  expect(popover.getByRole("status").textContent).toContain("Limite Images atteinte");
  click(/^Images.*Seedream/);
  expect(popover.getByRole("button", { name: /Seedream.*Limite insuffisante/ }).disabled).toBe(true);
  expect(popover.getByRole("button", { name: /Nano Banana 2.1 · Clé personnelle/ }).disabled).toBe(false);
  await act(async () => connection.set({ gemini: true, billing: { enabled: true, subscription: {
    ...subscription, images: 10, tier: "studio", imageRates: { ...subscription.imageRates, "trame/nano-banana-3": 10 },
  } } }));
  expect(popover.getByRole("button", { name: /Seedream/ }).disabled).toBe(false);
  expect(popover.getByRole("button", { name: /Nano Banana 3/ }).disabled).toBe(false);
  expect(popover.getByRole("button", { name: /Nano Banana 2.1 · Abonnement/ }).disabled).toBe(true);
  expect(saved).toEqual([]);
});

test("en mode invité, le lien de connexion conserve le retour vers l’atelier", async () => {
  const { ui } = await mount(undefined, "/atelier?local=true");
  const link = await ui.findByRole("link", { name: "Se connecter à Trame" });
  expect(new URL(link.href).searchParams.get("retour")).toStartWith("/atelier");
  expect(ui.queryByRole("progressbar", { name: /Assistant/ })).toBeNull();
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
