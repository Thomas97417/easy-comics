import { expect, test } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
import { defaultOptionsByProvider } from "@my-better-t-app/backend/agent/models";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { useLayerSelection } from "@/hooks/use-layer-selection";
import { indexLayers } from "@/lib/comic/layer-index";
import { newImage, newPage, newText } from "@/lib/comic/model";
import { promptExamples } from "./prompt-examples";

test("les exemples suivent le cadre d’une case et les verrous de la sélection", () => {
  const group = { kind: "group", panel: true, layers: [{ kind: "panel" }, { kind: "bubble" }] };
  const labels = (editable) => promptExamples([group], editable, false).map(({ label }) => label);
  expect(labels(true)).toContain("Illustrer la case");
  group.layers[0] = { kind: "image" };
  expect(labels(true)).toContain("Retoucher l’image");
  expect(labels(false)).toEqual(["Vérifier la lisibilité", "Demander conseil"]);
});

test("retirer le repère conserve le brouillon, la portée et le réglage de mémoire narrative", async () => {
  const env = { VITE_CONVEX_URL: "http://localhost:3210", VITE_CONVEX_SITE_URL: "http://localhost:3211" };
  const previousEnv = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost:3001/atelier", pretendToBeVisual: true,
  });
  window.HTMLElement.prototype.attachEvent = () => {};
  window.HTMLElement.prototype.detachEvent = () => {};
  const globals = { window, document: window.document, Element: window.Element, HTMLElement: window.HTMLElement };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(process.env, env);
  const page = newPage("Le quai");
  const bubble = { ...newText(page, "bubble"), name: "Bulle de gauche" };
  const image = newImage(page, new File(["image"], "Réverbère.png"), { naturalWidth: 180, naturalHeight: 140 });
  page.layers.push(bubble, image);
  const index = indexLayers(page.layers);
  const comic = { title: "Le départ", pages: [page] };
  const thread = {
    settings: { ...defaultOptionsByProvider.openrouter, includeMemory: false }, memory: [], cards: [], turns: [],
  };
  const sent = [];
  const client = {
    mutation: async (mutation, args) => {
      expect(getFunctionName(mutation)).toBe("agent/turns:send");
      sent.push(args);
    },
  };

  try {
    const { Chat } = await import("./chat");
    Object.assign(globalThis, globals);
    function StudioChat() {
      const selection = useLayerSelection(page, index, index.immovable);
      return createElement("div", null,
        createElement("button", { onClick: () => selection.selectLayer(bubble.id) }, "Sélectionner la bulle"),
        createElement("button", { onClick: () => selection.selectLayer(image.id) }, "Sélectionner l’image"),
        createElement("button", { onClick: () => selection.selectEntries([bubble.id, image.id]) }, "Sélectionner les deux"),
        createElement(Chat, {
          editor: { page, comic, draftKey: "repere", ...selection, canEditSelection: true },
          thread, visible: true, selected: true, conversationKey: null,
          connections: { openrouter: true },
        }),
      );
    }

    const ui = render(createElement(ConvexProvider, { client }, createElement(StudioChat)));
    const input = ui.getByRole("textbox", { name: "Message à l’agent" });
    const button = (name) => ui.getByRole("button", { name });
    const toggle = () => ui.getByRole("switch", { name: "Inclure la mémoire narrative dans cette conversation" });
    function typeMessage(text) {
      input.focus();
      fireEvent.change(input, { target: { value: text } });
      fireEvent.keyUp(input, { key: "End" });
    }

    expect(ui.queryByText("Repère pour l’agent")).toBeNull();
    expect(button("Créer une planche")).toBeTruthy();
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    fireEvent.click(button("Sélectionner la bulle"));
    expect(ui.getByText("Repère pour l’agent")).toBeTruthy();
    expect(ui.getByText(bubble.name)).toBeTruthy();
    expect(ui.getByText(page.name)).toBeTruthy();
    expect(ui.queryByText("Planche active")).toBeNull();
    expect(ui.queryByText("Tous les calques modifiables")).toBeNull();
    expect(ui.queryByText("Créer une planche")).toBeNull();
    typeMessage("Garde le ton familier.");
    fireEvent.click(button("Raccourcir la réplique"));
    expect(input.value).toStartWith("Garde le ton familier.\nRaccourcis la réplique");
    expect(window.document.activeElement).toBe(input);
    expect(sent).toHaveLength(0);
    typeMessage("Déplace cette bulle.");
    await act(async () => fireEvent.click(button("Envoyer")));
    const first = JSON.parse(sent[0].context);
    expect(sent[0].narrative).toBeUndefined();
    expect(first.active).toBe(page.id);
    expect(first.selection).toEqual([bubble.id]);
    expect(first.layers.map(({ id }) => id)).toEqual([bubble.id, image.id]);

    fireEvent.click(button("Sélectionner l’image"));
    expect(ui.getByText("Image jointe au message")).toBeTruthy();
    expect(ui.queryByText("Raccourcir la réplique")).toBeNull();
    fireEvent.click(button("Modifier le cadrage"));
    expect(input.value).toStartWith("Recadre l’image sélectionnée");
    fireEvent.click(button("Sélectionner les deux"));
    expect(ui.getByText("2 calques")).toBeTruthy();
    expect(ui.queryByText("Modifier le cadrage")).toBeNull();
    expect(button("Vérifier les chevauchements")).toBeTruthy();
    expect(input.value).toStartWith("Recadre l’image sélectionnée");
    expect(sent).toHaveLength(1);
    expect(ui.getByRole("textbox", { description: /Repère pour l’agent.*2 calques.*Image jointe au message/ })).toBe(input);
    expect(button(/Mémoire narrative.*Désactivée/)).toBeTruthy();
    const text = "Décale tous les calques.";
    typeMessage(text);
    fireEvent.click(button("Retirer le repère"));
    expect(button("Créer une planche")).toBeTruthy();
    expect(ui.queryByText("Repère pour l’agent")).toBeNull();
    expect(ui.queryByText("Image jointe au message")).toBeNull();
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    expect(ui.getByRole("textbox", { description: page.name })).toBe(input);
    expect(input.value).toBe(text);
    expect(window.document.activeElement).toBe(input);
    await act(async () => fireEvent.click(button("Envoyer")));
    expect(sent[1].text).toBe(text);
    expect(sent[1].sources).toEqual([]);
    expect(sent[1].narrative).toBeUndefined();
    expect(JSON.parse(sent[1].context)).toMatchObject({
      active: page.id, selection: [], layers: [expect.objectContaining({ id: bubble.id }), expect.objectContaining({ id: image.id })],
    });
  } finally {
    cleanup();
    window.close();
    Object.assign(globalThis, previous);
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
