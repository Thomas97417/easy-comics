import { expect, test } from "bun:test";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react/pure";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { ConvexProvider } from "convex/react";
import { JSDOM } from "jsdom";
import { createElement, useState } from "react";
import { useComicEditor } from "@/hooks/use-comic-editor";
import { newPage } from "@/lib/comic/model";
import { PagesPanel } from "../pages-panel";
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
  const untouched = newPage("Interlude");
  const comic = { title: "Un voyage", pages: [original, untouched] };
  const initialDraft = { comic, draftKey: crypto.randomUUID() };
  const turn = {
    _id: "turn", requestId: "request", status: "ready", settings: defaultOptions, outputs: [],
    scope: { active: original.id, selection: [] },
    plan: JSON.stringify({ message: "La suite du voyage.", commands: [
      { tool: "addText", pageId: original.id, id: "title", text: "Arrivée", bounds: { x: 10, y: 15, width: 300, height: 100 } },
      { tool: "createPage", pageId: "new", width: 900, height: 1200, name: "La suite" },
    ] }),
  };
  const mutations = [];
  const client = { mutation: async (_, args) => mutations.push(args) };
  const noop = () => {};
  let edited;

  function Studio() {
    const [active, setActive] = useState();
    const editor = useComicEditor({ initialDraft });
    edited = editor.comic;
    const preview = useStudioReview(editor);
    const proposal = useProposal({
      editor, visible: true, registerReview: preview.register, closePanel: noop,
      reviewPageId: preview.showing ? preview.page.id : undefined,
    }, active);
    return createElement("div", null,
      createElement(PagesPanel, { editor, pageId: preview.page.id, review: preview.review, onSelect: preview.selectPage, onClose: noop }),
      createElement(Workspace, {
        agent: true, showProperties: noop, editor, page: preview.page, review: preview.review,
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
    expect(edited).toBe(comic);

    const eye = workspace.getByRole("button", { name: "Masquer les modifications" });
    fireEvent.click(eye);
    expect(queryByRole("group", { name: "Aperçu de la proposition" })).toBeNull();
    expect(workspace.getByRole("button", { name: "Voir sur le canevas" })).toBe(eye);
    expect(getByRole("img", { name: "Planche Ouverture" })).toBe(canvas);
    expect([artboard.style.width, artboard.style.height, viewport.scrollTop]).toEqual([...size, 90]);
    expect(workspace.getByRole("button", { name: "Sélection (V)" }).disabled).toBe(false);

    fireEvent.click(eye);
    expect(workspace.getByRole("button", { name: "Masquer les modifications" })).toBe(eye);
    expect(getByRole("group", { name: "Aperçu de la proposition" })).toBeTruthy();
    fireEvent.click(getByRole("button", { name: "Masquer dans le fil" }));
    fireEvent.click(pages().getByRole("button", { name: /La suite.*Nouvelle page/ }));
    expect(getByRole("img", { name: "Planche La suite" })).toBeTruthy();
    expect(edited).toBe(comic);

    await act(async () => fireEvent.click(within(getByRole("group", { name: "Aperçu de la proposition" })).getByRole("button", { name: "Appliquer" })));
    expect(queryByRole("group", { name: "Aperçu de la proposition" })).toBeNull();
    expect(workspace.queryByRole("button", { name: "Voir sur le canevas" })).toBeNull();
    expect(getByRole("img", { name: "Planche La suite" })).toBeTruthy();
    expect(pages().queryByText("Nouvelle page")).toBeNull();
    expect(edited.pages).toHaveLength(3);
    expect(mutations).toEqual([{ id: "turn", applied: true }]);
  } finally {
    cleanup();
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
