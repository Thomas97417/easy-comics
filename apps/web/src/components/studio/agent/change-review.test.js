import { expect, spyOn, test } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { ConvexProvider } from "convex/react";
import { createElement, useLayoutEffect } from "react";
import { JSDOM } from "jsdom";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react/pure";
import { useComicEditor } from "@/hooks/use-comic-editor";
import { organizeStoryboard } from "@/lib/comic/agent/storyboard";
import { layoutPanels, newPage, newText } from "@/lib/comic/model";

const env = { VITE_CONVEX_URL: "http://localhost:3210", VITE_CONVEX_SITE_URL: "http://localhost:3211" };
const prior = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
Object.assign(process.env, env);
const { usePlanReview } = await import("./use-plan-review");
const { useStoryboardDraft, draftForTurn } = await import("./use-storyboard-draft");
const { useProposal } = await import("./use-proposal");
const { StoryboardPageView } = await import("./storyboard-page");
for (const [key, value] of Object.entries(prior)) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

test("les choix par modification, par case ou pour toute la planche pilotent le canevas et une seule annulation", async () => {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
  window.PointerEvent ??= window.MouseEvent;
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
      createElement(StoryboardPageView, { review: proposal.review, page: sheet, outputs: [] }),
    );
  }
  try {
    const ui = render(createElement(ConvexProvider, { client }, createElement(Studio)));
    const click = (name) => fireEvent.click(ui.getByRole("button", { name }));
    const texts = (sheet) => sheet.layers.flatMap((g) => g.layers.slice(1).map((l) => l.text));
    const toggle = (name) => fireEvent.click(ui.getByRole("checkbox", { name }));
    const section = within(ui.getByRole("region", { name: "Case 1" }));
    expect(section.getByText("A")).toBeTruthy();
    expect(section.getByText("A !")).toBeTruthy();
    expect(ui.queryByRole("button", { name: /Accepter|Refuser/i })).toBeNull();
    expect(ui.queryByRole("checkbox")).toBeNull();
    click("Modifier");
    toggle(/Modification 2/);
    expect(texts(review.pages[0])).toEqual(["A !", "B !", "C !"]);
    click("Annuler");
    click("Modifier");
    expect(ui.getByRole("checkbox", { name: /Modification 2/ }).getAttribute("aria-checked")).toBe("true");
    toggle(/Modification 2/);
    click("Enregistrer");
    expect(texts(review.pages[0])).toEqual(["A !", "B", "C !"]);
    click("Rétablir · Modification 2");
    click("Modifier");
    toggle("Inclure la case 1");
    click("Enregistrer");
    expect(texts(review.pages[0])).toEqual(["A", "B", "C !"]);
    const previousApply = review.apply;
    click("Aller à la case 2");
    click("Modifier");
    toggle(/Modification/);
    click("Enregistrer");
    expect(review).toBeUndefined();
    await act(async () => previousApply());
    expect(mutations).toEqual([]);
    click("Modifier");
    fireEvent.click(ui.getByText("Options de la planche"));
    toggle("Inclure toute la proposition");
    click("Enregistrer");
    expect(texts(review.pages[0])).toEqual(["A !", "B !", "C !"]);
    click("Aller à la case 1");
    click("Modifier");
    toggle(/Modification 1/);
    click("Enregistrer");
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

test("relecture d’une case, édition réversible, estimation et demande dictée sur un dialogue", async () => {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
  const globals = {
    window, document: window.document, Node: window.Node, Element: window.Element, HTMLElement: window.HTMLElement,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    ResizeObserver: class { observe() {} disconnect() {} },
  };
  const portal = spyOn(effects, "useIsoLayoutEffect").mockImplementation(useLayoutEffect);
  const saved = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  window.PointerEvent ??= window.MouseEvent;
  window.HTMLElement.prototype.attachEvent = () => {};
  window.HTMLElement.prototype.detachEvent = () => {};
  let cancelled = 0;
  window.SpeechRecognition = class {
    start() {
      this.onstart();
      this.onresult({ results: [[{ transcript: "la réplique." }]] });
    }
    stop() { this.onend(); }
    abort() { cancelled++; }
  };
  const pageId = "suite";
  const bounds = { x: 0, y: 0, width: 1000, height: 1400 };
  const prompt = "Dark rainy corridor.";
  const scene = "La silhouette s’avance dans le couloir.";
  const commands = [
    { tool: "createPage", pageId, name: "Page 6", width: 1000, height: 1400 },
    { tool: "createLayout", pageId, layout: "custom", frames: [{ id: "image", bounds }] },
    { tool: "generateImage", pageId, id: "image", scene, prompt },
    { tool: "addBubble", pageId, id: "speech", text: "Regarde-moi.", bounds, preset: "dialogue" },
    { tool: "groupLayers", pageId, id: "case", name: "Révélation", ids: ["image", "speech"] },
  ];
  const [page] = organizeStoryboard(commands, []);
  const turn = { _id: "turn", status: "approval", plan: JSON.stringify({ commands, message: "Suite" }) };
  let draft, review, closed = false;
  function Studio() {
    draft = draftForTurn(useStoryboardDraft(turn, false, { visible: true, draftKey: "test" }), turn);
    review = usePlanReview(turn).review;
    return createElement(StoryboardPageView, {
      page, review, draft, editable: true, outputs: [], close: () => { closed = true; },
      estimate: (count) => "Images sélectionnées · " + count,
    }, "Générer");
  }
  try {
    const ui = render(createElement(Studio));
    const click = (name) => fireEvent.click(ui.getByRole("button", { name }));
    const type = (name, value) => {
      const field = ui.getByRole("textbox", { name });
      fireEvent.focusIn(field);
      fireEvent.change(field, { target: { value } });
      fireEvent.keyUp(field, { key: "End" });
    };
    expect(ui.getByText(scene)).toBeTruthy();
    expect(ui.getByText(prompt).closest("details").open).toBe(false);
    expect(ui.queryByRole("complementary")).toBeNull();
    expect(ui.queryByRole("checkbox")).toBeNull();
    expect(ui.getAllByRole("button")).toHaveLength(2);
    click("Modifier");
    type("Dialogue", "Attends !");
    type("Prompt · Illustration", "Daylight.");
    fireEvent.click(ui.getByRole("checkbox", { name: "Illustration" }));
    expect(ui.getByText("Images sélectionnées · 0")).toBeTruthy();
    expect(review.count).toBe(4);
    click("Annuler");
    expect(draft.edits).toEqual([]);
    expect(ui.getByText(scene)).toBeTruthy();
    click("Modifier");
    type("Dialogue", " ");
    expect(ui.getByRole("button", { name: "Enregistrer" }).disabled).toBe(true);
    type("Dialogue", "Attends !");
    type("Prompt · Illustration", "Daylight.");
    click("Enregistrer");
    expect(ui.queryByText(scene)).toBeNull();
    expect(ui.getByText("Daylight.")).toBeTruthy();
    expect(draft.edits).toEqual([{ index: 2, value: "Daylight." }, { index: 3, value: "Attends !" }]);
    click("Demander une modification à l’IA");
    expect(ui.queryByText("Générer")).toBeNull();
    expect(ui.queryByRole("combobox")).toBeNull();
    expect(ui.getByRole("button", { name: "Planche entière" })).toBeTruthy();
    expect(ui.getByRole("button", { name: "Cibler · Page 6 · Case 1" })).toBeTruthy();
    expect(ui.getByRole("button", { name: "Cibler · Page 6 · Case 1 · Illustration" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(ui.getByText("Générer")).toBeTruthy();
    click("Demander une modification à l’IA");
    await act(async () => click("Cibler · Page 6 · Case 1 · Illustration"));
    await act(async () => click("Dicter le message"));
    await act(async () => click("Fermer la bulle"));
    expect(cancelled).toBe(1);
    expect(draft.notes).toEqual([]);
    await act(async () => click("Cibler · Page 6 · Case 1 · Dialogue"));
    type("Modification demandée", "Écourte");
    await act(async () => click("Dicter le message"));
    expect(ui.queryByRole("button", { name: "Ajouter au brouillon du chat" })).toBeNull();
    await act(async () => click("Valider la dictée"));
    expect(ui.getByRole("textbox").value).toBe("Écourte la réplique.");
    expect(draft.notes).toEqual([]);
    await act(async () => click("Ajouter au brouillon du chat"));
    expect(closed).toBe(true);
    expect(draft.notes).toEqual([{
      sourceTurnId: "turn", pageId, commandIndex: 3, label: "Page 6 · Case 1 · Dialogue", text: "Écourte la réplique.",
    }]);
    await act(async () => click("Cibler · Page 6 · Case 1"));
    type("Modification demandée", "Assombris la case.");
    await act(async () => fireEvent.keyDown(ui.getByRole("textbox"), { key: "Enter" }));
    expect(draft.notes[1]).toEqual({
      sourceTurnId: "turn", pageId, sectionId: "image", label: "Page 6 · Case 1", text: "Assombris la case.",
    });
    await act(async () => click("Planche entière"));
    type("Modification demandée", "Ajoute une marge.");
    await act(async () => click("Ajouter au brouillon du chat"));
    expect(draft.notes[2]).toEqual({ sourceTurnId: "turn", pageId, label: "Page 6", text: "Ajoute une marge." });
  } finally {
    await act(async () => cleanup());
    portal.mockRestore();
    window.close();
    Object.assign(globalThis, saved);
  }
});
