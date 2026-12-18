import { expect, spyOn, test } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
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
const { Chat } = await import("./chat");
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

function installReviewDom() {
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
  window.HTMLElement.prototype.scrollIntoView = () => {};
  return async () => {
    await act(async () => cleanup());
    portal.mockRestore();
    window.close();
    Object.assign(globalThis, saved);
  };
}

test("relecture d’une case, édition réversible, estimation et demande dictée sur un dialogue", async () => {
  const restore = installReviewDom();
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
    click(/Annoter/);
    expect(ui.queryByText("Générer")).toBeNull();
    const tools = ui.getByRole("group", { name: "Outils d’annotation" });
    expect(tools.closest("footer")).toBeNull();
    expect(within(tools).getByRole("button", { name: "Envoyer à l’IA" }).disabled).toBe(true);
    expect(ui.queryByRole("combobox")).toBeNull();
    expect(ui.getByRole("button", { name: "Planche entière" })).toBeTruthy();
    expect(ui.getByRole("button", { name: "Cibler · Page 6 · Case 1" })).toBeTruthy();
    expect(ui.getByRole("button", { name: "Cibler · Page 6 · Case 1 · Illustration" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(ui.getByText("Générer")).toBeTruthy();
    expect(ui.queryByRole("group", { name: "Outils d’annotation" })).toBeNull();
    click(/Annoter/);
    await act(async () => click("Cibler · Page 6 · Case 1 · Illustration"));
    await act(async () => click("Dicter le message"));
    await act(async () => click("Fermer la bulle"));
    expect(cancelled).toBe(1);
    expect(draft.notes).toEqual([]);
    await act(async () => click("Cibler · Page 6 · Case 1 · Dialogue"));
    type("Modification demandée", "Écourte");
    await act(async () => click("Dicter le message"));
    expect(ui.queryByRole("button", { name: "Ajouter l’annotation" })).toBeNull();
    await act(async () => click("Valider la dictée"));
    expect(ui.getByRole("textbox").value).toBe("Écourte la réplique.");
    expect(draft.notes).toEqual([]);
    await act(async () => click("Ajouter l’annotation"));
    expect(closed).toBe(false);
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
    await act(async () => click("Ajouter l’annotation"));
    expect(draft.notes[2]).toEqual({ sourceTurnId: "turn", pageId, label: "Page 6", text: "Ajoute une marge." });
    expect(closed).toBe(false);
    const dialogue = ui.getByRole("button", { name: "Cibler · Page 6 · Case 1 · Dialogue" });
    expect(dialogue.textContent).toBe("1");
    click("Masquer les repères");
    expect(dialogue.textContent).toBe("");
    expect(draft.notes).toHaveLength(3);
    click("Afficher les repères");
    expect(dialogue.textContent).toBe("1");
    await act(async () => click("3 annotations"));
    await act(async () => click("Modifier l’annotation · Page 6 · Case 1"));
    expect(ui.getByRole("textbox").value).toBe("Assombris la case.");
    type("Modification demandée", "Assombris le fond.");
    await act(async () => click("Enregistrer l’annotation"));
    expect(draft.notes[1].text).toBe("Assombris le fond.");
    await act(async () => click("Retirer l’annotation · Page 6"));
    expect(draft.notes).toHaveLength(2);
    await act(async () => fireEvent.keyDown(ui.getByRole("list", { name: "Annotations du découpage" }), { key: "Escape" }));
    await act(async () => click("Terminer"));
    expect(closed).toBe(false);
    expect(ui.getByText("2 annotations")).toBeTruthy();
    expect(ui.queryByRole("button", { name: "Planche entière" })).toBeNull();
    click(/Annoter/);
    await act(async () => click("Effacer les annotations de ce découpage"));
    await act(async () => click("Annuler"));
    expect(draft.notes).toHaveLength(2);
    await act(async () => click("Effacer les annotations de ce découpage"));
    await act(async () => click("Effacer"));
    expect(draft.notes).toHaveLength(0);
    expect(draft.edits).toHaveLength(2);
    expect(closed).toBe(false);
    expect(ui.getByRole("button", { name: "Planche entière" })).toBeTruthy();
  } finally {
    await restore();
  }
});

test("le découpage regroupe les annotations de plusieurs planches et conserve le brouillon du chat", async () => {
  const restore = installReviewDom();
  const page = newPage("Prologue");
  const editor = {
    draftKey: "test", page, comic: { title: "Test", pages: [page] },
    selectedEntries: [], selectedLayers: [], selectedEntryIds: new Set(),
  };
  const commands = ["a", "b"].flatMap((pageId, i) => [
    { tool: "createPage", pageId, name: "Page " + (i + 1), width: 1000, height: 1400 },
    { tool: "generateImage", pageId, id: "img" + i, prompt: "Un château." },
  ]);
  const turn = {
    _id: "active", requestId: "test", status: "approval", text: "Deux pages", settings: defaultOptions,
    plan: JSON.stringify({ commands, message: "Suite" }), outputs: [], attachments: [],
    scope: { active: page.id, selection: [] }, spent: 0, costKnown: true,
  };
  const sent = [];
  let offline = true;
  const client = {
    mutation: async (name, args) => {
      if (offline) throw new Error("Hors ligne");
      sent.push({ name: getFunctionName(name), ...args });
    },
  };
  try {
    const ui = render(createElement(ConvexProvider, { client }, createElement(Chat, {
      editor, visible: true, selected: true, connections: { openrouter: true },
      thread: { settings: defaultOptions, active: turn._id, turns: [turn], cards: [] },
    })));
    const click = async (name) => act(async () => fireEvent.click(ui.getByRole("button", { name })));
    function type(name, value) {
      const field = ui.getByRole("textbox", { name });
      fireEvent.focusIn(field);
      fireEvent.change(field, { target: { value } });
      fireEvent.keyUp(field, { key: "End" });
    }
    type("Message à l’agent", "À garder pour plus tard");
    await click("Ouvrir le découpage");
    await click(/Annoter/);
    await click("Cibler · Page 1 · Case 1 · Illustration");
    type("Modification demandée", "Ajoute une tour.");
    await click("Ajouter l’annotation");
    await click("Page 2");
    await click("Planche entière");
    type("Modification demandée", "Inverse les cases.");
    await click("Ajouter l’annotation");
    expect(sent).toHaveLength(0);
    await click("Envoyer à l’IA");
    expect(ui.getByRole("dialog", { name: "Découpage" })).toBeTruthy();
    expect(ui.getByRole("button", { name: "2 annotations" })).toBeTruthy();
    offline = false;
    await click("Envoyer à l’IA");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      name: "agent/turns:send", text: "", attachments: [], revisionOf: turn._id,
      annotations: [
        { sourceTurnId: turn._id, pageId: "a", commandIndex: 1, text: "Ajoute une tour." },
        { sourceTurnId: turn._id, pageId: "b", text: "Inverse les cases." },
      ],
    });
    expect(ui.queryByRole("dialog", { name: "Découpage" })).toBeNull();
    expect(ui.queryByRole("list", { name: "Annotations du découpage" })).toBeNull();
    expect(ui.getByRole("textbox", { name: "Message à l’agent" }).value).toBe("À garder pour plus tard");
  } finally {
    await restore();
  }
});
