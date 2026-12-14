import { expect, test } from "bun:test";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react/pure";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { ConvexProvider } from "convex/react";
import { JSDOM } from "jsdom";
import { createElement, useState } from "react";
import { useComicProject } from "@/hooks/use-comic-project";
import { newPage, newPanel, newText } from "@/lib/comic/model";
import { LayersPanel } from "../layers-panel";
import { useLayerPanel } from "../use-layer-panel";
import { useStudioReview } from "../use-studio-review";
import { Workspace } from "../workspace";

const env = { VITE_CONVEX_URL: "http://localhost:3210", VITE_CONVEX_SITE_URL: "http://localhost:3211" };
const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
Object.assign(process.env, env);
const { useProposal } = await import("./use-proposal");
for (const [key, value] of Object.entries(previous)) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

test("l’aperçu conserve le cadrage et affiche les nouvelles pages et les pages à valider", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
    ResizeObserver: class { observe() {} disconnect() {} },
  };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  dom.window.HTMLCanvasElement.prototype.getContext = () => null;
  Object.defineProperty(dom.window.document, "fonts", { value: { load: async () => [] } });
  const original = newPage("Ouverture", { width: 1000, height: 1400 });
  const caption = { ...newText(original, "text"), name: "Légende" };
  const frame = { ...newPanel(original), name: "Case témoin" };
  original.layers = [{ kind: "group", id: "scene", name: "Scène", locked: false, layers: [caption, frame] }];
  const untouched = newPage("Interlude");
  const comic = { title: "Un voyage", pages: [original, untouched] };
  const initialDraft = { comic, draftKey: crypto.randomUUID() };
  const turn = {
    _id: "turn", requestId: "request", status: "ready", settings: defaultOptions, outputs: [],
    scope: { active: original.id, selection: [caption.id] },
    plan: JSON.stringify({ message: "La suite du voyage.", commands: [
      { tool: "updateLayer", pageId: original.id, id: caption.id, patch: { name: "Légende revue" } },
      { tool: "addText", pageId: original.id, id: "title", text: "Arrivée", bounds: { x: 10, y: 15, width: 300, height: 100 } },
      { tool: "createPage", pageId: "new", width: 900, height: 1200, name: "La suite" },
      { tool: "addText", pageId: "new", id: "next-title", text: "Suite", bounds: { x: 10, y: 15, width: 300, height: 100 } },
    ] }),
  };
  const mutations = [];
  const client = { mutation: async (_, args) => mutations.push(args) };
  const noop = () => {};
  let edited;
  let editing;

  function Studio() {
    const [active, setActive] = useState();
    const project = useComicProject({ initialDraft });
    const preview = useStudioReview(project);
    const { editor, readOnly } = preview;
    const layerPanel = useLayerPanel(editor);
    edited = editor.comic;
    editing = editor;
    const proposal = useProposal({
      editor, visible: true, registerReview: preview.register, closePanel: noop,
      reviewPageId: preview.showing ? preview.page.id : undefined,
    }, active);
    return createElement("div", null,
      createElement(LayersPanel, {
        editor, layerPanel, page: preview.page, readOnly, layerChanges: preview.layerChanges, review: preview.review,
        pendingPages: preview.pendingPages, open: true, onSelectPage: preview.selectPage, onClose: noop,
        onSelectionChange: noop, onImport: noop,
      }),
      createElement(Workspace, {
        agent: true, showProperties: noop, editor, page: preview.page, readOnly, review: preview.review,
        keepAspect: false, tool: "select", setTool: noop, showMeasurements: false, toggleMeasurements: noop,
        panel: null, togglePanel: noop, onEditImage: noop, onImport: noop,
      }),
      createElement("button", { onClick: () => setActive(turn) }, "Recevoir la proposition"),
      createElement("button", { onClick: proposal.togglePreview }, proposal.showing ? "Masquer dans le fil" : "Voir dans le fil"),
    );
  }

  try {
    const { getByRole, queryByRole } = render(createElement(ConvexProvider, { client }, createElement(Studio)));
    const workspace = within(getByRole("main", { name: "Canevas" }));
    expect(workspace.queryByRole("button", { name: "Voir sur le canevas" })).toBeNull();
    const canvas = getByRole("img", { name: "Planche Ouverture" });
    const artboard = canvas.parentElement;
    const viewport = artboard.parentElement.parentElement;
    fireEvent.click(getByRole("button", { name: "Zoom avant" }));
    const size = [artboard.style.width, artboard.style.height];
    viewport.scrollTop = 90;
    const pages = () => within(getByRole("list", { name: "Pages" }));

    await act(async () => fireEvent.click(getByRole("button", { name: "Recevoir la proposition" })));
    expect(getByRole("group", { name: "Aperçu de la proposition" })).toBeTruthy();
    expect(getByRole("img", { name: "Planche Ouverture" })).toBe(canvas);
    expect([artboard.style.width, artboard.style.height, viewport.scrollTop]).toEqual([...size, 90]);
    expect(pages().getByRole("button", { name: /Ouverture.*Modifications À valider/ }).getAttribute("aria-current")).toBe("page");
    expect(pages().getByRole("button", { name: /Interlude.*calque/ })).toBeTruthy();
    const newPageButton = pages().getByRole("button", { name: /La suite.*Nouvelle page/ });
    const layerList = getByRole("list", { name: "Calques" });
    const layers = () => within(getByRole("list", { name: "Calques" }));
    expect(layerList.closest("[inert]")).toBeNull();
    expect(layerList.tabIndex).toBe(0);
    expect(layers().getByRole("button", { name: "Légende revue Modifications À valider" }).disabled).toBe(true);
    expect(layers().getByRole("button", { name: "Texte Nouveau calque" })).toBeTruthy();
    const freeLayer = layers().getByRole("button", { name: "Case témoin" });
    expect(freeLayer.disabled).toBe(false);
    expect(getByRole("button", { name: "Ajouter un calque" }).disabled).toBe(false);
    fireEvent.click(layers().getByRole("button", { name: "Replier · Scène" }));
    expect(layers().queryByText("Légende revue")).toBeNull();
    expect(layers().getByRole("button", { name: "Scène Modifications À valider" })).toBeTruthy();
    fireEvent.click(layers().getByRole("button", { name: "Déplier · Scène" }));
    expect(edited).toBe(comic);
    fireEvent.click(layers().getByRole("button", { name: "Case témoin" }));
    expect(editing.layer.id).toBe(frame.id);
    act(() => {
      editing.updateLayer(caption.id, { name: "Conflit" });
      editing.removePage(original.id);
      editing.updateLayer(frame.id, { name: "Case retouchée" });
    });
    expect(layers().getByRole("button", { name: "Case retouchée" }).disabled).toBe(false);
    expect(pages().getByRole("button", { name: /La suite.*Nouvelle page/ })).toBe(newPageButton);
    expect(edited.pages[0].layers[0].layers[0]).toBe(caption);
    expect(getByRole("group", { name: "Aperçu de la proposition" })).toBeTruthy();

    const eye = workspace.getByRole("button", { name: "Masquer les modifications" });
    fireEvent.click(eye);
    expect(queryByRole("group", { name: "Aperçu de la proposition" })).toBeNull();
    expect(workspace.getByRole("button", { name: "Voir sur le canevas" })).toBe(eye);
    expect(getByRole("img", { name: "Planche Ouverture" })).toBe(canvas);
    expect([artboard.style.width, artboard.style.height, viewport.scrollTop]).toEqual([...size, 90]);
    expect(workspace.getByRole("button", { name: "Sélection (V)" }).disabled).toBe(false);
    expect(getByRole("list", { name: "Calques" })).toBe(layerList);
    expect(layers().getByRole("button", { name: "Légende Modifications À valider" }).disabled).toBe(true);
    expect(layers().queryByText("Nouveau calque")).toBeNull();

    fireEvent.click(eye);
    expect(workspace.getByRole("button", { name: "Masquer les modifications" })).toBe(eye);
    expect(getByRole("group", { name: "Aperçu de la proposition" })).toBeTruthy();
    fireEvent.click(pages().getByRole("button", { name: /Interlude.*calque/ }));
    const addText = workspace.getByRole("button", { name: "Ajouter un texte" });
    expect(getByRole("img", { name: "Planche Interlude" })).toBeTruthy();
    expect(addText.disabled).toBe(false);
    fireEvent.click(addText);
    expect(editing.page.layers).toHaveLength(1);
    fireEvent.click(workspace.getByRole("button", { name: "Annuler" }));
    expect(editing.page.layers).toHaveLength(0);
    fireEvent.click(workspace.getByRole("button", { name: "Rétablir" }));
    expect(editing.page.layers).toHaveLength(1);
    expect(edited.pages).toHaveLength(2);

    fireEvent.click(getByRole("button", { name: "Masquer dans le fil" }));
    fireEvent.click(pages().getByRole("button", { name: /La suite.*Nouvelle page/ }));
    expect(getByRole("img", { name: "Planche La suite" })).toBeTruthy();
    expect(layers().getByRole("button", { name: "Texte Nouveau calque" })).toBeTruthy();
    expect(layers().queryByText("Scène")).toBeNull();
    expect(workspace.getByRole("button", { name: "Ajouter un texte" }).disabled).toBe(true);
    expect(edited.pages).toHaveLength(2);

    await act(async () => fireEvent.click(within(getByRole("group", { name: "Aperçu de la proposition" })).getByRole("button", { name: "Appliquer" })));
    expect(queryByRole("group", { name: "Aperçu de la proposition" })).toBeNull();
    expect(workspace.queryByRole("button", { name: "Voir sur le canevas" })).toBeNull();
    expect(getByRole("img", { name: "Planche La suite" })).toBeTruthy();
    expect(pages().queryByText("Nouvelle page")).toBeNull();
    expect(layers().getByRole("button", { name: "Texte" }).disabled).toBe(false);
    expect(edited.pages).toHaveLength(3);
    expect(edited.pages[0].layers[0].layers.map(({ name }) => name)).toEqual(["Légende revue", "Case retouchée"]);
    expect(edited.pages[1].layers[0].kind).toBe("text");
    expect(mutations).toEqual([{ id: "turn", applied: true }]);
  } finally {
    cleanup();
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
