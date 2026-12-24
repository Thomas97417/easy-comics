import { expect, spyOn, test } from "bun:test";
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

test("les suggestions sont des phrases complètes dans chaque contexte de l’atelier", () => {
  const image = { kind: "image", name: "La sentinelle" };
  const text = { kind: "text", name: "Titre", text: "Le retour" };
  const selections = [
    [], [image], [text], [image, text], [{ ...text, sound: {} }],
    [{ kind: "panel", name: "Case 1" }], [{ kind: "bubble", name: "Dialogue", text: "Où es-tu ?" }],
    [{ kind: "effect", name: "Pluie" }], [{ kind: "group", name: "Scène", layers: [image, text] }],
  ];
  const examples = [
    ...selections.flatMap((selection) => promptExamples(selection, true, false)),
    ...promptExamples([image], false, false),
    ...promptExamples([image], true, true),
  ];
  for (const { prompt } of examples) {
    expect(prompt).toBe(prompt.trim());
    expect(prompt).toMatch(/[.!?]$/);
  }
});

test("les exemples suivent le cadre d’une case et les verrous de la sélection", () => {
  const group = { kind: "group", name: "Le signal", panel: true, layers: [{ kind: "panel", name: "Case 1" }, { kind: "bubble" }] };
  const labels = (editable) => promptExamples([group], editable, false).map(({ label }) => label);
  expect(labels(true)).toContain("Illustrer la case");
  group.layers[0] = { kind: "image", name: "Le signal" };
  expect(labels(true)).toContain("Retoucher l’image");
  expect(labels(false)).toEqual(["Vérifier la lisibilité", "Demander conseil"]);
});

test("seul un clic sur une suggestion liée au dessin le joint, même sans mémoire narrative", async () => {
  const env = { VITE_CONVEX_URL: "http://localhost:3210", VITE_CONVEX_SITE_URL: "http://localhost:3211" };
  const previousEnv = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost:3001/atelier", pretendToBeVisual: true,
  });
  window.HTMLElement.prototype.attachEvent = () => {};
  window.HTMLElement.prototype.detachEvent = () => {};
  window.PointerEvent ??= window.MouseEvent;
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

  const files = await import("@/lib/comic/agent/files");
  const upload = spyOn(files, "uploadReference").mockResolvedValue("fichier");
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
          editor: { page, comic, draftKey: "exemples", ...selection, canEditSelection: true },
          thread, visible: true, selected: true, conversationKey: null,
          connections: { openrouter: true },
        }),
      );
    }

    const ui = render(createElement(ConvexProvider, { client }, createElement(StudioChat)));
    const input = ui.getByRole("textbox", { name: "Message à l’agent" });
    const button = (name) => ui.getByRole("button", { name });
    const references = () => button("Références · Mémoire narrative désactivée");
    function typeMessage(text) {
      input.focus();
      fireEvent.change(input, { target: { value: text } });
      fireEvent.keyUp(input, { key: "End" });
    }

    expect(ui.queryByText("Repère pour l’agent")).toBeNull();
    expect(button("Créer une planche")).toBeTruthy();
    expect(ui.queryByRole("switch")).toBeNull();
    expect(references().querySelector(".lucide-book-open")).toBeTruthy();
    fireEvent.click(button("Sélectionner la bulle"));
    expect(ui.queryByText("Repère pour l’agent")).toBeNull();
    expect(ui.queryByText(bubble.name)).toBeNull();
    expect(ui.getByText(page.name)).toBeTruthy();
    expect(ui.queryByText("Planche active")).toBeNull();
    expect(ui.queryByText("Tous les calques modifiables")).toBeNull();
    expect(ui.queryByText("Créer une planche")).toBeNull();
    typeMessage("Garde le ton familier.");
    fireEvent.click(button("Raccourcir la réplique"));
    expect(input.value).toStartWith("Garde le ton familier.\nRaccourcis la réplique");
    expect(window.document.activeElement).toBe(input);
    expect(sent).toHaveLength(0);
    expect(input.value).toContain("« Bulle de gauche »");
    await act(async () => fireEvent.click(button("Envoyer")));
    const first = JSON.parse(sent[0].context);
    expect(sent[0].narrative).toBeUndefined();
    expect(first.active).toBe(page.id);
    expect(first.selection).toEqual([]);
    expect(first.layers.map(({ id }) => id)).toEqual([bubble.id, image.id]);

    fireEvent.click(button("Sélectionner l’image"));
    expect(ui.queryByRole("list", { name: "Pièces jointes" })).toBeNull();
    expect(ui.queryByText("Image jointe au message")).toBeNull();
    expect(ui.queryByText("Raccourcir la réplique")).toBeNull();
    fireEvent.click(button("Modifier le cadrage"));
    const framing = "Recadre l’image « Réverbère » pour mettre en valeur le sujet principal, sans la redessiner.";
    expect(input.value).toBe(framing);
    expect(button("Agrandir « Réverbère »").querySelector("img").src).toStartWith("blob:");
    expect(upload).not.toHaveBeenCalled();
    fireEvent.click(button("Retirer Réverbère"));
    expect(ui.queryByRole("list", { name: "Pièces jointes" })).toBeNull();
    expect(input.value).toBe(framing);
    expect(button("Envoyer").disabled).toBe(false);
    fireEvent.click(button("Sélectionner les deux"));
    expect(ui.queryByText("Modifier le cadrage")).toBeNull();
    expect(button("Vérifier les chevauchements")).toBeTruthy();
    expect(input.value).toBe(framing);
    expect(sent).toHaveLength(1);
    expect(ui.queryByRole("button", { name: "Retirer le repère" })).toBeNull();
    expect(references().getAttribute("aria-expanded")).toBe("false");
    expect(ui.queryByText("Repère pour l’agent")).toBeNull();
    expect(ui.queryByText("Image jointe au message")).toBeNull();
    expect(ui.queryByRole("switch")).toBeNull();
    expect(ui.getByRole("textbox", { description: page.name })).toBe(input);
    expect(window.document.activeElement).toBe(input);
    await act(async () => fireEvent.click(button("Envoyer")));
    expect(sent[1].text).toBe(framing);
    expect(sent[1].sources).toEqual([]);
    expect(sent[1].annotationImages).toBeUndefined();
    expect(sent[1].narrative).toBeUndefined();
    expect(JSON.parse(sent[1].context)).toMatchObject({
      active: page.id, selection: [], layers: [expect.objectContaining({ id: bubble.id }), expect.objectContaining({ id: image.id })],
    });
    expect(upload).not.toHaveBeenCalled();

    fireEvent.click(button("Sélectionner l’image"));
    fireEvent.click(button("Retoucher l’image"));
    fireEvent.click(button("Ajouter des lignes de vitesse"));
    fireEvent.click(button("Sélectionner la bulle"));
    expect(button("Retirer Réverbère")).toBeTruthy();
    expect(upload).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(button("Envoyer")));
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledWith("exemples", image.source);
    expect(sent[2].narrative).toBeUndefined();
    expect(sent[2].sources).toEqual([{ layerId: image.id, file: "fichier" }]);
    expect(JSON.parse(sent[2].context).selection).toEqual([image.id]);
    expect(ui.queryByRole("list", { name: "Pièces jointes" })).toBeNull();

    comic.scenario = "La route est coupée.";
    thread.supportsStoryPlan = true;
    fireEvent.click(button("Sélectionner l’image"));
    const request = "Vérifie la cohérence du chapitre.";
    typeMessage(request);
    await act(async () => fireEvent.click(button("Envoyer")));
    expect(sent[3].text).toBe(request);
    expect(JSON.parse(sent[3].context).storyPlan).toEqual({ chapter: comic.scenario, pages: expect.stringContaining(page.name) });
    expect(sent[3].narrative).toBeUndefined();

    thread.supportsStoryPlan = false;
    fireEvent.click(button("Sélectionner la bulle"));
    typeMessage(request);
    expect(ui.getByText(/Notes de scénario privées/).textContent).toContain(comic.scenario);
    await act(async () => fireEvent.click(button("Envoyer")));
    expect(sent[4].text).toContain(comic.scenario);
    expect(JSON.parse(sent[4].context).storyPlan).toBeUndefined();
    fireEvent.click(ui.getByRole("switch", { name: "Joindre les extraits du scénario" }));
    typeMessage(request);
    await act(async () => fireEvent.click(button("Envoyer")));
    expect(sent[5].text).toBe(request);
    expect(JSON.parse(sent[5].context).storyPlan).toBeUndefined();
  } finally {
    upload.mockRestore();
    cleanup();
    window.close();
    Object.assign(globalThis, previous);
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
