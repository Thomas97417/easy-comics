import { expect, mock, test } from "bun:test";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { createElement } from "react";
import { mount, project, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { AccountDropZone } from "./account-drop-zone";

setupProjectTabs();

const renewal = Date.now() + 28 * 86_400_000;
const subscription = {
  tier: "pro", remaining: 64, usage: { chat: 8, images: 28 },
  resetsAt: renewal, expiresAt: renewal,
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

async function setup(sub = subscription) {
  const connection = query({ gemini: true, connected: false, billing: { enabled: true, subscription: sub } });
  const thread = { ...query(null), localQueryResult: mock(() => null) };
  const mutation = mock();
  const { ui } = await mount(project, "/atelier", "L’orage", {
    queries: {
      "auth:getCurrentUser": query({ _id: "creator", name: "Camille" }),
      "agent/keys:connection": connection,
      "agent/studio:conversations": query([{ conversationKey: crypto.randomUUID(), title: "Le phare" }]),
      "agent/studio:get": thread,
    },
    mutation,
  });
  const account = await ui.findByRole("button", { name: /Camille/ });
  fireEvent.click(account);
  const popover = within(await ui.findByRole("dialog"));
  const click = (name) => fireEvent.click(popover.getByRole("button", { name }));
  return { ui, account, popover, click, connection, thread, mutation };
}

test("le compte affiche le quota et les liens de réglages sans charger la conversation active", async () => {
  const { ui, popover, click, thread, mutation } = await setup();
  expect(popover.queryByText("Facturation de cette conversation")).toBeNull();
  expect(popover.queryByRole("button", { name: /^(Assistant|Images)/ })).toBeNull();
  expect(thread.localQueryResult).not.toHaveBeenCalled();
  expect(popover.getByRole("link", { name: "Connexions IA" }).href).toContain("/settings?section=security");
  expect(popover.getByRole("link", { name: "Mon abonnement" }).href).toContain("/settings?section=subscription");
  click("Fermer le compte");
  await waitFor(() => expect(ui.queryByRole("dialog")).toBeNull());
  expect(mutation).not.toHaveBeenCalled();
});

test("la jauge et le détail de la consommation suivent le quota du compte", async () => {
  const { account, popover, connection } = await setup();
  const arcs = () => [...account.querySelectorAll("circle[pathLength]")].map((arc) => arc.getAttribute("stroke-dasharray"));
  expect(arcs()).toEqual(["64 100"]);
  expect(within(account).queryByText("64")).toBeNull();
  expect(within(account).getByText(/64 % restants/).classList.contains("sr-only")).toBe(true);
  expect(popover.getByRole("progressbar", { name: "Quota Trame mensuel restant" }).value).toBe(64);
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
  await act(async () => connection.set({ gemini: true, billing: { enabled: true, subscription: {
    ...subscription, remaining: 0, usage: { chat: 72, images: 28 },
    chatAvailable: { "trame/flash": false, "trame/flash-lite": false },
  } } }));
  expect(arcs()).toEqual(["0 100"]);
  expect(within(account).queryByText("0")).toBeNull();
  expect(account.textContent).toContain("0 % restants · Quota insuffisant");
  expect(popover.getByRole("status").textContent).toContain("Quota Trame épuisé");
});

test("le compte gratuit donne accès aux réglages sans afficher de quota", async () => {
  const { popover, account } = await setup(null);
  expect(account.textContent).toContain("Trame Gratuit");
  expect(popover.queryByRole("progressbar")).toBeNull();
  expect(popover.getByRole("link", { name: "Connexions IA" })).toBeTruthy();
  expect(popover.getByRole("link", { name: "Découvrir Trame Pro" })).toBeTruthy();
  expect(popover.queryByRole("button", { name: /^(Assistant|Images)/ })).toBeNull();
});

test("les avertissements du quota mensuel suivent le solde encore utilisable", async () => {
  const { popover, connection } = await setup();
  for (const [remaining, message] of [[25, "Dernier quart du quota"], [10, "Quota faible"], [5, "Quota presque épuisé"]]) {
    await act(async () => connection.set({ billing: { enabled: true, subscription: {
      ...subscription, remaining, usage: { chat: 8, images: 92 - remaining },
    } } }));
    expect(popover.getByRole("status").textContent).toBe(message);
  }
});

test("le détail ouvert suit le coût des appels même si le solde ne permet plus aucune demande", async () => {
  const { account, popover, click, mutation, connection } = await setup();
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
  await update(0.04, 91.96);
  expect(account.textContent).toContain("< 0,1 % restants");
  expect(popover.getByText("< 0,1 %")).toBeTruthy();
  await update(0, 94);
  expect(popover.getByRole("progressbar").value).toBe(0);
  expect(popover.getByText(/Aucun supplément/)).toBeTruthy();
  expect(mutation).not.toHaveBeenCalled();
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

test("le second anneau suit les recharges sans faire disparaître le solde mensuel", async () => {
  const sub = {
    ...subscription, remaining: 0, available: 30, usage: { chat: 60, images: 40 },
    packs: [{ size: "small", percent: 50, currency: "eur", amount: 500 }],
    topup: { remaining: 60, equivalent: 30, expiresAt: renewal - 1, count: 1, first: true },
  };
  const { account, popover, connection } = await setup(sub);
  const arcs = () => [...account.querySelectorAll("circle[pathLength]")].map(arc =>
    [arc.getAttribute("r"), arc.getAttribute("stroke-dasharray")]);
  expect(arcs()).toEqual([["12", "0 100"], ["16", "60 100"]]);
  expect(account.textContent).toContain("Recharges · 60 % restants");
  expect(popover.getByRole("progressbar", { name: "Solde des recharges" }).value).toBe(60);
  expect(popover.getByText(/Équivalent à 30 %/)).toBeTruthy();
  expect(popover.queryByRole("status")).toBeNull();
  const link = popover.getByRole("link", { name: /Acheter une recharge/ });
  expect(link.target).toBe("_blank");
  expect(link.href).toContain("/settings?section=subscription#recharges");
  await act(async () => connection.set({ billing: { enabled: true, subscription: {
    ...sub, available: 0, topup: undefined,
  } } }));
  expect(arcs()).toEqual([["16", "0 100"]]);
  expect(popover.getByRole("status").textContent).toContain("Quota Trame épuisé");
});
