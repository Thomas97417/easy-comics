import { expect, spyOn, test } from "bun:test";
import { ConvexProvider } from "convex/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { JSDOM } from "jsdom";
import { act, cleanup, renderHook } from "@testing-library/react/pure";
import { newPage } from "../../../lib/comic/model";
import { useComicEditor } from "../../../hooks/use-comic-editor";

const previous = {
  VITE_CONVEX_URL: process.env.VITE_CONVEX_URL,
  VITE_CONVEX_SITE_URL: process.env.VITE_CONVEX_SITE_URL,
};
process.env.VITE_CONVEX_URL = "http://localhost:3210";
process.env.VITE_CONVEX_SITE_URL = "http://localhost:3211";
const { useProposal } = await import("./use-proposal");
const { AgentImageProvider } = await import("./image-session");
const files = await import("../../../lib/comic/agent/files");
for (const [key, value] of Object.entries(previous)) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

test.each(["retouche", "réouverture"])("le Directeur remplace seulement le dessin corrigé dans B et attend le choix de l’auteur après %s", async mode => {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
  const saved = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window, document: window.document });
  const images = { b: new Blob(["quai"]), a: new Blob(["gare"]), correction: new Blob(["jaune"]) };
  const queries = new QueryClient();
  const load = spyOn(files, "fetchImage").mockImplementation(async (_, id) => images[id]);
  const prepare = spyOn(files, "drawingBlob").mockImplementation(async blob => blob);
  const page = newPage("Ouverture");
  const initialDraft = { draftKey: crypto.randomUUID(), comic: { title: "Test", pages: [page] } };
  const pageId = page.id;
  const plan = JSON.stringify({ message: "Suite", commands: [
    { tool: "createLayout", pageId, layout: "split", frames: [{ id: "a" }, { id: "b" }] },
    ...["b", "a"].map(id => ({ tool: "generateImage", pageId, id, prompt: "Gare" })),
  ] });
  const turn = {
    _id: "test", status: "ready", requestId: "req", settings: { direct: true, director: true },
    scope: { active: page.id, selection: [] }, outputs: ["b", "a"], plan, text: "Deux cases",
    direction: { stage: "complete", plan, preferAfter: true, issues: [{ image: 2, replacement: "correction" }] },
  };
  const mutations = [];
  const client = { mutation: async (_, args) => mutations.push(args) };
  try {
    const pending = { ...turn, direction: { stage: "review", issues: [{ image: 2, correction: "Manteau jaune" }] } };
    const { result, rerender } = renderHook(current => {
      const editor = useComicEditor({ initialDraft });
      return { editor, proposal: useProposal({ editor, visible: true, closePanel: () => {} }, current) };
    }, { initialProps: mode === "retouche" ? pending : turn, wrapper: ({ children }) => createElement(ConvexProvider, { client },
      createElement(QueryClientProvider, { client: queries },
        createElement(AgentImageProvider, { owner: "alice", sessionId: "session" }, children))) });
    await act(async () => {});
    if (mode === "retouche") {
      const original = result.current.proposal.director.current.pages;
      await act(async () => rerender({ ...pending, status: "drawing",
        direction: { ...pending.direction, issues: [{ ...pending.direction.issues[0], approved: true }] } }));
      await act(async () => rerender(turn));
      expect(result.current.proposal.director.comparison.before).toBe(original);
    }
    expect(prepare).toHaveBeenCalledTimes(3);
    const { comparison } = result.current.proposal.director;
    expect(comparison.before[0].layers[0].source).toBe(images.a);
    expect(comparison.after[0].layers[0].source).toBe(images.correction);
    expect(comparison.after[0].layers[1].source).toBe(images.b);
    expect(mutations).toEqual([]);
    await act(async () => comparison.choose(false));
    expect(result.current.proposal.director.current.pages[0].layers[0].source).toBe(images.a);
    await act(async () => comparison.choose(true));
    await act(async () => result.current.proposal.apply());
    expect(result.current.editor.page.layers[0].source).toBe(images.correction);
    expect(mutations).toEqual([{ id: "test", applied: true, after: true }]);
  } finally {
    cleanup();
    load.mockRestore();
    prepare.mockRestore();
    queries.clear();
    window.close();
    Object.assign(globalThis, saved);
  }
});

test("refuser puis restaurer des cases conserve les identifiants, les fichiers et leurs positions", async () => {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
  const saved = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window, document: window.document });
  const images = { b: new Blob(["quai"]), a: new Blob(["gare"]) };
  const queries = new QueryClient();
  const load = spyOn(files, "fetchImage").mockImplementation(async (_, id) => images[id]);
  const prepare = spyOn(files, "drawingBlob").mockImplementation(async blob => blob);
  const page = newPage("Ouverture");
  const initialDraft = { draftKey: crypto.randomUUID(), comic: { title: "Test", pages: [page] } };
  const pageId = "suite";
  const turn = {
    _id: "test", status: "ready", requestId: "req", settings: { direct: false }, trace: { cards: [] },
    scope: { active: page.id, selection: [] }, outputs: ["b", "a"],
    plan: JSON.stringify({ message: "Suite", commands: [
      { tool: "createPage", pageId, name: "Suite", width: 900, height: 1200 },
      { tool: "createLayout", pageId, layout: "split", frames: [{ id: "a" }, { id: "b" }] },
      ...["b", "a"].map((id) => ({ tool: "generateImage", pageId, id, prompt: "Gare" })),
    ] }),
  };
  let review;
  const mutations = [];
  const client = { mutation: async (_, args) => mutations.push(args) };
  const registerReview = (value) => {
    review = value;
    return () => { review = undefined; };
  };
  try {
    const { result } = renderHook(() => {
      const editor = useComicEditor({ initialDraft });
      return { editor, proposal: useProposal({ editor, visible: true, registerReview, closePanel: () => {} }, turn) };
    }, { wrapper: ({ children }) => createElement(ConvexProvider, { client },
      createElement(QueryClientProvider, { client: queries },
        createElement(AgentImageProvider, { owner: "alice", sessionId: "session" }, children))) });
    await act(async () => {});
    const original = review.pages[0];
    expect(original.layers[0].source).toBe(images.a);
    await act(async () => result.current.proposal.review.decide(["frame:a"], false));
    expect(review.pages[0].layers).toHaveLength(1);
    expect(review.pages[0].layers[0].source).toBe(images.b);
    expect(review.pages[0].layers[0].x).toBe(original.layers[1].x);
    await act(async () => result.current.proposal.review.decide(["3"], true));
    expect(review.pages[0]).toEqual(original);
    await act(async () => result.current.proposal.review.decide(["frame:b"], false));
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => review.apply());
    expect(result.current.editor.page.id).toBe(original.id);
    expect(result.current.editor.page.layers[0].source).toBe(images.a);
    expect(mutations).toEqual([{
      id: "test", applied: true, excluded: ["frame:b", "2"],
      links: { pages: [{ alias: pageId, id: original.id }], layers: [{ alias: "a", id: original.layers[0].id }] },
    }]);
  } finally {
    cleanup();
    load.mockRestore();
    prepare.mockRestore();
    queries.clear();
    window.close();
    Object.assign(globalThis, saved);
  }
});

for (const scenario of ["direct", "aperçu", "conversation", "édition concurrente", "application concurrente", "réouverture", "autre onglet"]) {
  test("proposition sur le canevas · " + scenario, async () => {
    const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
    let channel;
    if (scenario === "autre onglet") {
      dom.window.BroadcastChannel = class extends dom.window.EventTarget {
        constructor() {
          super();
          channel = this;
        }
        postMessage() {}
      };
    }
    const prior = { window: globalThis.window, document: globalThis.document };
    Object.assign(globalThis, { window: dom.window, document: dom.window.document });
    const mutations = [];
    const client = { mutation: async (_, args) => mutations.push(args) };
    const page = newPage("Page 1");
    const comic = { title: "Un voyage", pages: [page] };
    const initialDraft = { comic, draftKey: crypto.randomUUID() };
    const turn = {
      _id: "turn",
      requestId: "req",
      scope: { active: page.id, selection: [] },
      status: "ready",
      settings: { direct: !["aperçu", "conversation", "application concurrente"].includes(scenario) },
      plan: JSON.stringify({
        message: "Titre",
        commands: [
          {
            tool: "addText",
            pageId: page.id,
            id: "title",
            text: "Paris",
            bounds: { x: 10, y: 15, width: 300, height: 100 },
          },
        ],
      }),
    };
    let review;
    const props = {
      closePanel: () => {},
      registerReview: (next) => {
        review = next;
        return () => { if (review === next) review = undefined; };
      },
    };
    try {
      const { result, rerender } = renderHook(
        ({ active, visible }) => {
          const editor = useComicEditor({ initialDraft });
          const proposal = useProposal({ ...props, editor, visible }, active);
          return { proposal, editor };
        },
        {
          initialProps: { active: undefined, visible: scenario !== "conversation" },
          wrapper: ({ children }) => createElement(ConvexProvider, { client }, children),
        },
      );
      await act(async () => {});
      if (scenario !== "réouverture") result.current.proposal.origin.current = { requestId: "req", comic };
      if (scenario === "édition concurrente") act(() => result.current.editor.addPanel());
      if (scenario === "autre onglet")
        act(() =>
          channel.dispatchEvent(new dom.window.MessageEvent("message", { data: initialDraft.draftKey })),
        );
      await act(async () => rerender({ active: turn, visible: scenario !== "conversation" }));
      if (scenario !== "direct") {
        expect(mutations).toHaveLength(0);
        expect(result.current.editor.layers.some((l) => l.kind === "text")).toBe(false);
      }
      if (scenario === "conversation") {
        expect(review.visible).toBe(false);
        await act(async () => result.current.proposal.apply());
        expect(review).toBeUndefined();
      } else if (scenario === "application concurrente") {
        act(() => {
          result.current.editor.addPanel();
          result.current.proposal.apply();
        });
        expect(mutations).toHaveLength(0);
        expect(result.current.editor.layers.map(({ kind }) => kind)).toEqual(["panel"]);
        expect(review.visible).toBe(true);
        await act(async () => result.current.proposal.apply());
      } else if (scenario !== "direct") {
        expect(review).toMatchObject({ visible: true, changed: scenario !== "aperçu" });
        const { apply, pages } = review;
        act(() => result.current.proposal.togglePreview());
        expect(review.visible).toBe(false);
        act(() => result.current.proposal.togglePreview());
        expect(review.visible).toBe(true);
        expect(review.pages).toBe(pages);
        act(() => {
          result.current.proposal.apply();
          apply();
        });
      }
      expect(mutations).toEqual([{ id: "turn", applied: true }]);
      expect(result.current.editor.layers.at(-1).text).toBe("Paris");
      if (scenario.endsWith("concurrente")) expect(result.current.editor.layers[0].kind).toBe("panel");
    } finally {
      cleanup();
      dom.window.close();
      Object.assign(globalThis, prior);
    }
  });
}
