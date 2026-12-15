import { expect, test } from "bun:test";
import { ConvexProvider } from "convex/react";
import { createElement } from "react";
import { JSDOM } from "jsdom";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react/pure";
import { useComicEditor } from "@/hooks/use-comic-editor";
import { organizeStoryboard } from "@/lib/comic/agent/storyboard";
import { layoutPanels, newPage, newText } from "@/lib/comic/model";

const env = { VITE_CONVEX_URL: "http://localhost:3210", VITE_CONVEX_SITE_URL: "http://localhost:3211" };
const prior = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
Object.assign(process.env, env);
const { useProposal } = await import("./use-proposal");
const { ReviewBar } = await import("./storyboard-review");
const { StoryboardPageView } = await import("./storyboard-page");
for (const [key, value] of Object.entries(prior)) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

test("les choix par modification, par case ou pour toute la planche pilotent le canevas et une seule annulation", async () => {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
  const globals = { window, document: window.document, Element: window.Element, HTMLElement: window.HTMLElement };
  const saved = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  const page = newPage("Page 3");
  const frames = layoutPanels(page, "split").map((frame, i) => ({ ...frame, name: "Case " + (i + 1) }));
  const lines = ["A", "B", "C"].map((text) => ({ ...newText(page, "bubble"), text }));
  page.layers = [
    { id: "group1", kind: "group", locked: false, name: "Début", layers: [frames[0], lines[0], lines[1]] },
    { id: "group2", kind: "group", locked: false, name: "Fin", layers: [frames[1], lines[2]] },
  ];
  const comic = { title: "Test", pages: [page] };
  const initialDraft = { comic, draftKey: crypto.randomUUID() };
  const commands = lines.map(({ id, text }) => ({
    tool: "updateLayer", pageId: page.id, id, patch: { text: text + " !" },
  }));
  const [sheet] = organizeStoryboard(commands, [page]);
  expect(sheet.sections.map((s) => s.steps.map((item) => item.index))).toEqual([[0, 1], [2]]);
  const turn = {
    _id: "turn", requestId: "req", scope: { active: page.id, selection: [] },
    status: "ready", settings: { direct: false }, outputs: [],
    plan: JSON.stringify({ message: "Lettrage", commands }),
  };
  const mutations = [];
  const client = { mutation: async (_, args) => mutations.push(args) };
  let editor, review;
  const registerReview = (next) => {
    review = next;
    return () => { if (next === review) review = undefined; };
  };
  function Studio() {
    editor = useComicEditor({ initialDraft });
    const proposal = useProposal({ editor, visible: true, registerReview, closePanel: () => {} }, turn);
    return createElement("div", null,
      createElement(ReviewBar, { review: proposal.review }),
      createElement(StoryboardPageView, { review: proposal.review, page: sheet, outputs: [] }),
    );
  }
  try {
    const ui = render(createElement(ConvexProvider, { client }, createElement(Studio)));
    const click = (name) => fireEvent.click(ui.getByRole("button", { name }));
    const texts = (sheet) => sheet.layers.flatMap((g) => g.layers.slice(1).map((l) => l.text));
    const section = within(ui.getByRole("heading", { name: "Case 1" }).closest("li"));
    expect(section.getByText("A")).toBeTruthy();
    expect(section.getByText("A !")).toBeTruthy();
    click("Refuser · Page 3 · Case 1 · Modification 2");
    expect(texts(review.pages[0])).toEqual(["A !", "B", "C !"]);
    click("Refuser · Page 3 · Case 1");
    expect(texts(review.pages[0])).toEqual(["A", "B", "C !"]);
    const previousApply = review.apply;
    click("Tout refuser");
    expect(review).toBeUndefined();
    await act(async () => previousApply());
    expect(mutations).toEqual([]);
    click("Tout accepter");
    expect(texts(review.pages[0])).toEqual(["A !", "B !", "C !"]);
    click("Tout refuser");
    click("Accepter · Page 3 · Case 1");
    click("Accepter · Page 3 · Case 2 · Modification 1");
    click("Refuser · Page 3 · Case 1 · Modification 1");
    expect(texts(review.pages[0])).toEqual(["A", "B !", "C !"]);
    expect(editor.comic).toBe(comic);
    await act(async () => review.apply());
    expect(texts(editor.page)).toEqual(["A", "B !", "C !"]);
    expect(mutations).toEqual([{ id: "turn", applied: true, excluded: ["0"] }]);
    act(() => editor.undo());
    expect(texts(editor.page)).toEqual(["A", "B", "C"]);
  } finally {
    cleanup();
    window.close();
    Object.assign(globalThis, saved);
  }
});
