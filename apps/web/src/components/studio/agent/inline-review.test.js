import { expect, test } from "bun:test";
import { act, fireEvent, render, renderHook, within } from "@testing-library/react/pure";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { ConvexProvider } from "convex/react";
import { setupCanvas, useProposal } from "./canvas-test-utils";
import { createElement, useState } from "react";
import { useComicProject } from "@/hooks/use-comic-project";
import { newPage, newPanel, newText } from "@/lib/comic/model";
import { blankComic } from "@/lib/comic/webtoon";
import { LayersPanel } from "../layers-panel";
import { useLayerPanel } from "../use-layer-panel";
import { useStudioReview } from "../use-studio-review";
import { useStudioPanels } from "../use-studio-panels";
import { Workspace } from "../workspace";

test("une découpe en T sélectionne le groupe dès l’application et s’annule en une fois", async () => {
  const restore = setupCanvas();
  const page = newPage("Panorama");
  const frame = newPanel(page);
  page.layers = [frame];
  const initialDraft = { comic: { title: "Test", pages: [page] }, draftKey: crypto.randomUUID() };
  const turn = {
    _id: "cut", requestId: "request", status: "ready", settings: { ...defaultOptions, direct: false }, outputs: [],
    text: "Découpe en deux, puis recoupe la droite en deux", scope: { active: page.id, selection: [frame.id] },
    plan: JSON.stringify({ message: "Trois cases", commands: [{
      tool: "cutPanel", pageId: page.id, id: frame.id, columns: 2, gap: 12, newIds: ["haut", "bas"],
      cuts: [{ perpendicularTo: 1, through: { x: .75, y: .5 }, toStop: 1 }],
    }] }),
  };
  const client = { mutation: async () => {} };
  try {
    const { result } = renderHook(() => {
      const preview = useStudioReview(useComicProject({ initialDraft }));
      const proposal = useProposal({
        editor: preview.editor, visible: true, registerReview: preview.register, closePanel: () => {},
      }, turn);
      return { ...preview, proposal };
    }, { wrapper: ({ children }) => createElement(ConvexProvider, { client }, children) });
    await act(async () => {});
    const [group] = result.current.page.layers;
    expect(group.layers).toHaveLength(3);
    expect(result.current.editor.page.layers).toEqual([frame]);
    await act(async () => result.current.proposal.apply());
    expect(result.current.editor.group?.id).toBe(group.id);
    expect(result.current.editor.selectedLayers).toHaveLength(3);
    act(() => result.current.editor.undo());
    expect(result.current.editor.page.layers).toEqual([frame]);
  } finally {
    restore();
  }
});

test("l’aperçu webtoon montre l’espace proposé et la suite du chapitre avant application", async () => {
  const restore = setupCanvas();
  const comic = blankComic(true);
  const initialDraft = { comic, draftKey: crypto.randomUUID() };
  const pageId = comic.pages[0].id;
  const turn = {
    _id: "webtoon", requestId: "request", status: "ready", settings: defaultOptions, outputs: [],
    scope: { active: pageId, selection: [] },
    plan: JSON.stringify({ message: "Un silence", commands: [
      { tool: "updatePage", pageId, patch: { height: 2400, gapAfter: 720, background: "#ffeed0" } },
      { tool: "createPage", pageId: "fin", name: "Révélation", width: 1080, height: 2600, cover: true },
    ] }),
  };
  const noop = () => {};
  let proposal, editor;
  function Studio() {
    const preview = useStudioReview(useComicProject({ initialDraft }));
    editor = preview.editor;
    proposal = useProposal({
      editor, visible: true, registerReview: preview.register, closePanel: noop,
      reviewPageId: preview.page.id,
    }, turn);
    return createElement(Workspace, {
      agent: true, editor, panels: useStudioPanels(1200), page: preview.page, readOnly: preview.readOnly,
      review: preview.review, selectPage: preview.selectPage, keepAspect: false, tool: "select", setTool: noop,
      showMeasurements: false, toggleMeasurements: noop, onEditImage: noop, onImport: noop,
    });
  }
  try {
    const ui = render(createElement(ConvexProvider, { client: { mutation: async () => {} } }, createElement(Studio)));
    await ui.findByRole("group", { name: "Aperçu de la proposition" });
    const active = ui.container.querySelector("[data-active-sequence]");
    expect(active.style.backgroundColor).toBe("rgb(255, 238, 208)");
    expect(parseFloat(active.style.paddingBottom)).toBeCloseTo(100 * 720 / 1080);
    expect(ui.queryByRole("slider", { name: "Espace après la séquence" })).toBeNull();
    expect(editor.comic).toBe(comic);
    fireEvent.click(ui.getByRole("button", { name: "Modifier Révélation" }));
    expect(ui.getByRole("img", { name: "Révélation" })).toBeTruthy();
    await act(async () => proposal.apply());
    expect(editor.comic.pages[0]).toMatchObject({ height: 2400, gapAfter: 720 });
    expect(editor.comic.coverPageId).toBe(editor.page.id);
    expect(editor.page.name).toBe("Révélation");
    act(() => editor.undo());
    expect(editor.comic).toEqual(comic);
  } finally {
    restore();
  }
});

test("l’aperçu conserve le cadrage et affiche les nouvelles pages et les pages à valider", async () => {
  const restore = setupCanvas();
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
  let proposal;

  function Studio() {
    const [active, setActive] = useState();
    const project = useComicProject({ initialDraft });
    const preview = useStudioReview(project);
    const { editor, readOnly } = preview;
    const layerPanel = useLayerPanel(editor);
    edited = editor.comic;
    editing = editor;
    proposal = useProposal({
      editor, visible: true, registerReview: preview.register, closePanel: noop,
      reviewPageId: preview.showing ? preview.page.id : undefined,
    }, active);
    return createElement("div", null,
      createElement(LayersPanel, {
        editor, layerPanel, page: preview.page, readOnly, layerChanges: preview.layerChanges, review: preview.review,
        pendingPages: preview.pendingPages, position: "docked", onSelectPage: preview.selectPage, onClose: noop,
        onSelectionChange: noop, onImport: noop,
      }),
      createElement(Workspace, {
        agent: true, panels: useStudioPanels(1200), editor, page: preview.page, readOnly, review: preview.review, selectPage: preview.selectPage,
        keepAspect: false, tool: "select", setTool: noop, showMeasurements: false, toggleMeasurements: noop,
        onEditImage: noop, onImport: noop,
      }),
      createElement("button", { onClick: () => setActive(turn) }, "Recevoir la proposition"),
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

    expect(workspace.queryByRole("button", { name: "Masquer les modifications" })).toBeNull();
    expect(workspace.queryByRole("button", { name: "Appliquer" })).toBeNull();
    act(() => proposal.togglePreview());
    expect(queryByRole("group", { name: "Aperçu de la proposition" })).toBeNull();
    const eye = workspace.getByRole("button", { name: "Voir sur le canevas" });
    expect(getByRole("img", { name: "Planche Ouverture" })).toBe(canvas);
    expect([artboard.style.width, artboard.style.height, viewport.scrollTop]).toEqual([...size, 90]);
    expect(workspace.getByRole("button", { name: "Sélection (V)" }).disabled).toBe(false);
    expect(getByRole("list", { name: "Calques" })).toBe(layerList);
    expect(layers().getByRole("button", { name: "Légende Modifications À valider" }).disabled).toBe(true);
    expect(layers().queryByText("Nouveau calque")).toBeNull();

    fireEvent.click(eye);
    expect(workspace.queryByRole("button", { name: "Voir sur le canevas" })).toBeNull();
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

    act(() => proposal.togglePreview());
    fireEvent.click(pages().getByRole("button", { name: /La suite.*Nouvelle page/ }));
    expect(getByRole("img", { name: "Planche La suite" })).toBeTruthy();
    expect(layers().getByRole("button", { name: "Texte Nouveau calque" })).toBeTruthy();
    expect(layers().queryByText("Scène")).toBeNull();
    expect(workspace.getByRole("button", { name: "Ajouter un texte" }).disabled).toBe(true);
    expect(edited.pages).toHaveLength(2);

    await act(async () => proposal.apply());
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
    restore();
  }
});
