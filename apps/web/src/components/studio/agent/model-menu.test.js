import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { act, cleanup, fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement, useLayoutEffect, useState } from "react";
import { RouterContextProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { BillingContext } from "@/components/subscription/access";
import { defaultOptions, defaultOptionsByProvider } from "@my-better-t-app/backend/agent/models";
import { ModelMenu } from "./model-menu";
import { ApplicationMode } from "./application-mode";
import { ChatCosts } from "./composer-actions";

let previous;

beforeEach(() => {
  const { window } = new JSDOM("<!doctype html>", { pretendToBeVisual: true });
  const globals = {
    window, document: window.document, Node: window.Node, Element: window.Element, HTMLElement: window.HTMLElement,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    ResizeObserver: class { observe() {} disconnect() {} },
  };
  previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  // Base UI is loaded before JSDOM and otherwise skips mounting the menu portal.
  spyOn(effects, "useIsoLayoutEffect").mockImplementation(useLayoutEffect);
});

afterEach(async () => {
  // Flush pending React portal effects before restoring the host window.
  await act(async () => cleanup());
  window.close();
  mock.restore();
  Object.assign(globalThis, previous);
});

async function openMenu(disabled = false, tier) {
  const change = mock();
  const openConnections = mock();
  function Menu() {
    const [settings, setSettings] = useState(tier ? defaultOptionsByProvider.trame : defaultOptions);
    return createElement(ModelMenu, {
      settings, disabled, openConnections, connections: { trame: !!tier, openrouter: true, openai: true, gemini: false },
      change: (patch) => {
        change(patch);
        setSettings((current) => ({ ...current, ...patch }));
      },
    });
  }
  const root = createRootRoute();
  const router = createRouter({
    routeTree: root.addChildren([createRoute({ path: "/settings", getParentRoute: () => root })]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  const ui = render(createElement(RouterContextProvider, { router },
    createElement(BillingContext.Provider, { value: { subscription: tier ? { tier } : null } }, createElement(Menu))));
  const trigger = ui.getByRole("button", { name: "Modèles et réglages" });
  fireEvent.mouseDown(trigger, { button: 0 });
  await ui.findByRole("menu");
  const section = (name) => ui.getByRole("menuitem", { name });
  const option = (name) => ui.getByRole("menuitemradio", { name });
  return { section, option, change, openConnections, ui };
}

test("Directeur se choisit indépendamment de l’application automatique et annonce le budget visuel", async () => {
  const manual = mock();
  function Mode() {
    const [director, setDirector] = useState(false);
    return createElement("div", {},
      createElement(ApplicationMode, { director, setDirector, direct: false, onChange: manual }),
      createElement(ChatCosts, { director, provider: "openrouter" }));
  }
  const ui = render(createElement(Mode));
  expect(ui.getByText(/Appels selon la demande/)).toBeTruthy();
  expect(ui.queryByText(/Le Directeur peut ajouter/)).toBeNull();
  fireEvent.mouseDown(ui.getByRole("button", { name: /Mode d’application · Aperçu/ }), { button: 0 });
  const option = name => ui.getByRole("menuitemradio", { name });
  await ui.findByRole("menu");
  expect(option(/^Standard/).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(option(/^Directeur/));
  expect(ui.getByText(/Le Directeur peut ajouter jusqu’à deux appels/)).toBeTruthy();
  expect(ui.getByText(/Chaque appel peut être facturé/)).toBeTruthy();
  expect(manual).not.toHaveBeenCalled();
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
  fireEvent.mouseDown(ui.getByRole("button", { name: /Mode d’application · Directeur/ }), { button: 0 });
  await ui.findByRole("menu");
  expect(option(/^Aperçu/).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(option(/^Standard/));
  expect(ui.getByText(/Appels selon la demande/)).toBeTruthy();
  expect(ui.queryByText(/Le Directeur peut ajouter/)).toBeNull();
});

test("les choix de dictée, chat et image restent indépendants et modifiables dans le même menu", async () => {
  window.webkitSpeechRecognition = class {};
  const { section, option, change, openConnections, ui } = await openMenu();
  expect(ui.queryAllByRole("menuitemradio")).toHaveLength(0);
  fireEvent.click(section(/Dictée vocale Automatique · OpenRouter/));
  expect(option(/Automatique/).getAttribute("aria-checked")).toBe("true");
  expect(option(/Gemini Transcribe/).getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(option(/Web Speech API/));
  expect(change).toHaveBeenLastCalledWith({ dictation: "browser" });
  expect(section(/Dictée vocale Web Speech API/)).toBeTruthy();
  fireEvent.click(section(/^Conversation/));
  expect(ui.queryByRole("menuitemradio", { name: /Web Speech/ })).toBeNull();
  fireEvent.click(option(/Sol OpenAI/));
  expect(change).toHaveBeenLastCalledWith({ chatModel: "openai/gpt-6.1-sol" });
  expect(section(/Dictée vocale Web Speech API/)).toBeTruthy();
  fireEvent.click(section(/^Illustration/));
  fireEvent.click(option(/Nano Banana 2.1 OpenRouter/));
  expect(change).toHaveBeenLastCalledWith({ imageModel: "google/gemini-nano-banana-2.1" });
  fireEvent.click(section(/^Dictée vocale/));
  fireEvent.click(option(/Whisper/));
  expect(change).toHaveBeenLastCalledWith({ dictation: "openrouter" });
  fireEvent.click(option(/Automatique/));
  expect(section(/Dictée vocale Automatique · OpenAI/)).toBeTruthy();
  fireEvent.click(section(/Gérer les connexions IA/));
  expect(openConnections).toHaveBeenCalledTimes(1);
});

test.each([
  ["Conversation", ["Économique", "Économique", "Standard", "Élevée", "Élevée", "Élevée", "Élevée"]],
  ["Illustration", ["Économique", "Standard", "Standard", "Standard", "Élevée", "Élevée"]],
])("%s classe les modèles par consommation au sein de chaque groupe", async (label, expected) => {
  const { section, ui } = await openMenu(false, "studio");
  fireEvent.click(section(new RegExp("^" + label)));
  expect(ui.getByText("OpenRouter · Compte personnel")).toBeTruthy();
  const models = ui.getAllByRole("menuitemradio", { name: /OpenRouter/ });
  expect(models.map((row) => within(row).getByRole("img").textContent)).toEqual(expected);
});

test("la consommation estimée suit le modèle choisi et reste distincte de la dictée", async () => {
  const { section, option } = await openMenu(false, "pro");
  const indicator = (row) => within(row).getByRole("img", { name: /Consommation estimée/ });
  expect(indicator(section(/^Conversation/)).getAttribute("aria-label")).toContain("Économique");
  fireEvent.click(section(/^Conversation/));
  expect(indicator(option(/Claude Haiku 5.5 Trame/)).textContent).toBe("Économique");
  expect(indicator(option(/Gemini 3.8 Flash Trame/)).textContent).toBe("Standard");
  expect(indicator(section(/Claude Sonnet 5.5 Trame/)).textContent).toBe("Élevée");
  fireEvent.click(option(/Claude Sonnet 5.5 OpenRouter/));
  expect(indicator(section(/^Conversation/)).getAttribute("aria-label")).toContain("Élevée");
  fireEvent.click(section(/^Illustration/));
  expect(indicator(option(/Seedream 5.0 Flash Trame/)).textContent).toBe("Économique");
  expect(indicator(option(/Nano Banana 2.1 OpenRouter/)).textContent).toBe("Standard");
  expect(indicator(option(/GPT Image 2.6 Flare OpenAI/)).textContent).toBe("Élevée");
  fireEvent.click(section(/^Dictée vocale/));
  expect(within(option(/Automatique/)).queryByRole("img")).toBeNull();
});

test("l’ouverture au clavier suit le choix actif et le menu signale les services indisponibles", async () => {
  const { option, section, change } = await openMenu();
  fireEvent.click(section(/^Conversation/), { detail: 0 });
  await waitFor(() => expect(document.activeElement === option(/Claude Haiku 5.5 OpenRouter/)).toBe(true));
  fireEvent.click(section(/^Dictée vocale/), { detail: 0 });
  await waitFor(() => expect(document.activeElement === option(/Automatique/)).toBe(true));
  expect(option(/Web Speech API/).getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(option(/Web Speech API/));
  expect(change).not.toHaveBeenCalled();
});

test("les réglages restent consultables pendant une demande sans pouvoir changer de modèle", async () => {
  const { section, option, change } = await openMenu(true);
  fireEvent.click(section(/^Dictée vocale/));
  expect(option(/GPT-Transcribe/).getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(option(/GPT-Transcribe/));
  expect(change).not.toHaveBeenCalled();
});

test("Pro présente Studio sans changer de modèle et permet de payer le même modèle via OpenRouter", async () => {
  const { option, section, change, ui } = await openMenu(false, "pro");
  fireEvent.click(section(/^Conversation/));
  expect(ui.getAllByRole("menuitemradio")[0]).toBe(option(/Claude Haiku 5.5 Trame/));
  fireEvent.click(section(/Claude Sonnet 5.5 Trame .*Studio/));
  expect(change).not.toHaveBeenCalled();
  expect(ui.getByText(/Affinez le rythme/)).toBeTruthy();
  expect(section(/Passer à Trame Studio/).getAttribute("href")).toBe("/settings?section=subscription");
  fireEvent.click(option(/Claude Sonnet 5.5 OpenRouter/));
  expect(change).toHaveBeenLastCalledWith({ chatModel: "anthropic/claude-sonnet-5.5" });
  fireEvent.click(section(/^Illustration/));
  fireEvent.click(section(/Nano Banana 3 Trame .*Studio/));
  expect(change).toHaveBeenCalledTimes(1);
  fireEvent.click(option(/Nano Banana 3 OpenRouter/));
  expect(change).toHaveBeenLastCalledWith({ imageModel: "google/gemini-nano-banana-3" });
});

test("Studio sélectionne les modèles avancés sur son abonnement", async () => {
  const { option, section, change, ui } = await openMenu(false, "studio");
  fireEvent.click(section(/^Conversation/));
  expect(ui.getAllByRole("menuitemradio")[0]).toBe(option(/Claude Haiku 5.5 Trame/));
  fireEvent.click(option(/Gemini 4 Hydrogen Trame/));
  expect(change).toHaveBeenLastCalledWith({ chatModel: "trame/hydrogen" });
  fireEvent.click(section(/^Illustration/));
  fireEvent.click(option(/GPT Image 2.6 Sunburst Trame/));
  expect(change).toHaveBeenLastCalledWith({ imageModel: "trame/sunburst" });
});

test("sans abonnement OpenRouter donne accès aux modèles avancés et aux variantes GPT personnelles", async () => {
  const { option, section, change } = await openMenu();
  fireEvent.click(section(/^Conversation/));
  fireEvent.click(option(/GPT.*Sol OpenRouter/));
  expect(change).toHaveBeenLastCalledWith({ chatModel: "openrouter/gpt-6.1-sol" });
  fireEvent.click(option(/Gemini 4 Hydrogen OpenRouter/));
  expect(change).toHaveBeenLastCalledWith({ chatModel: "google/gemini-4-hydrogen" });
  fireEvent.click(section(/^Illustration/));
  fireEvent.click(option(/GPT Image 2.6 Sunburst OpenRouter/));
  expect(change).toHaveBeenLastCalledWith({ imageModel: "openai/gpt-image-2.6-sunburst" });
});
