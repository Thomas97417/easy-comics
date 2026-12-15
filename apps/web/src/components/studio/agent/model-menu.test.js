import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement, useLayoutEffect, useState } from "react";
import { defaultOptions } from "@my-better-t-app/backend/agent/models";
import { ModelMenu } from "./model-menu";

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

async function openMenu(disabled = false) {
  const change = mock();
  const openConnections = mock();
  function Menu() {
    const [settings, setSettings] = useState(defaultOptions);
    return createElement(ModelMenu, {
      settings, disabled, openConnections, connections: { openrouter: true, openai: true, gemini: false },
      change: (patch) => {
        change(patch);
        setSettings((current) => ({ ...current, ...patch }));
      },
    });
  }
  const ui = render(createElement(Menu));
  const trigger = ui.getByRole("button", { name: "Modèles et réglages" });
  fireEvent.mouseDown(trigger, { button: 0 });
  await ui.findByRole("menu");
  const section = (name) => ui.getByRole("menuitem", { name });
  const option = (name) => ui.getByRole("menuitemradio", { name });
  return { section, option, change, openConnections, ui };
}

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

test("l’ouverture au clavier suit le choix actif et le menu signale les services indisponibles", async () => {
  const { option, section, change } = await openMenu();
  fireEvent.click(section(/^Conversation/), { detail: 0 });
  await waitFor(() => expect(document.activeElement === option(/Gemini 3.5 Flash/)).toBe(true));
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
