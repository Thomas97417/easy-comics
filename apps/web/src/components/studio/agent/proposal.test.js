import { expect, test } from "bun:test";
import { ConvexProvider } from "convex/react";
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
for (const [key, value] of Object.entries(previous)) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

for (const scenario of ["direct", "aperçu", "édition concurrente", "réouverture", "autre onglet"]) {
  test("proposition sur le canevas · " + scenario, async () => {
    const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
    let channel;
    if (scenario === "autre onglet") {
      dom.window.BroadcastChannel = class extends dom.window.EventTarget {
        constructor() {
          super();
          channel = this;
        }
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
      settings: { direct: scenario !== "aperçu" },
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
    const props = { canvas: document.body, visible: true, closePanel: () => {}, reviewing: () => {} };
    try {
      const { result, rerender } = renderHook(
        (active) => {
          const editor = useComicEditor({ initialDraft });
          const proposal = useProposal({ ...props, editor }, active);
          return { proposal, editor };
        },
        { wrapper: ({ children }) => createElement(ConvexProvider, { client }, children) },
      );
      await act(async () => {});
      if (scenario !== "réouverture") result.current.proposal.origin.current = { requestId: "req", comic };
      if (scenario === "édition concurrente") act(() => result.current.editor.addPanel());
      if (scenario === "autre onglet")
        act(() =>
          channel.dispatchEvent(new dom.window.MessageEvent("message", { data: initialDraft.draftKey })),
        );
      await act(async () => rerender(turn));
      if (scenario !== "direct") {
        expect(mutations).toHaveLength(0);
        expect(result.current.editor.layers.some((l) => l.kind === "text")).toBe(false);
        if (scenario !== "aperçu") {
          expect(result.current.proposal.overlay).toBeFalsy();
          await act(async () => result.current.proposal.inspect());
        }
        const { apply, changed } = result.current.proposal.overlay.children.props;
        expect(changed).toBe(scenario !== "aperçu");
        act(() => {
          apply();
          apply();
        });
      }
      expect(mutations).toEqual([{ id: "turn", applied: true }]);
      expect(result.current.editor.layers.at(-1).text).toBe("Paris");
      if (scenario === "édition concurrente") expect(result.current.editor.layers[0].kind).toBe("panel");
    } finally {
      cleanup();
      dom.window.close();
      Object.assign(globalThis, prior);
    }
  });
}
