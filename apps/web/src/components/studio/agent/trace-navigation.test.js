import { expect, test } from "bun:test";
import { act, fireEvent, render } from "@testing-library/react/pure";
import { createElement as h, useRef } from "react";
import { ConvexProvider } from "convex/react";
import { useComicProject } from "@/hooks/use-comic-project";
import { newPage, newPanel, newText } from "@/lib/comic/model";
import { useStudioReview } from "../use-studio-review";
import { setupCanvas, useProposal } from "./canvas-test-utils";
import { TraceCanvasProvider, TraceHighlight } from "./trace-canvas";
import { PlanningActivity } from "./planning-activity";
import { traceTargets } from "./trace-targets";
import { WorkPlanPanel } from "./work-plan-panel";

const { TraceNavigation } = await import("./trace-navigation");
const done = (tool, target) => ({ tool, target, startedAt: 0, status: "done" });

function studio(pages, turn) {
  const initialDraft = { comic: { title: "Test", pages }, draftKey: crypto.randomUUID() };
  const mutations = [];
  const client = { mutation: async (_, args) => mutations.push(args) };
  let preview, proposal;
  const plan = turn.plan && JSON.parse(turn.plan);
  function Studio() {
    preview = useStudioReview(useComicProject({ initialDraft }));
    const { editor, page, locate } = preview;
    const viewport = useRef(null);
    proposal = useProposal({
      editor, visible: true, registerReview: preview.register, closePanel: () => {},
    }, turn.status === "ready" ? turn : undefined);
    return h(TraceCanvasProvider, { page, onVisit: t => locate(t.pageId, t.layerIds, t.reviewId) },
      h(WorkPlanPanel, { turn, plan, proposal }),
      h(TraceNavigation, { turn, pages, plan, director: proposal.director },
        h(PlanningActivity, { turn, preview: proposal.director.current })),
      h("div", { ref: viewport, "data-testid": "canvas" }, h(TraceHighlight, { page, scale: 1, viewport })));
  }
  const ui = render(h(ConvexProvider, { client }, h(Studio)));
  return {
    ...ui, mutations, initialDraft, get preview() { return preview; }, get proposal() { return proposal; },
    outlines: () => ui.getByTestId("canvas").querySelectorAll("g rect, g polygon"),
  };
}

test("survol, clavier et clic retrouvent les bons calques sans créer d’historique", async () => {
  const restore = setupCanvas();
  try {
    const first = newPage("Ouverture");
    const page = newPage("Réponse");
    const a = newText(page, "bubble"), b = newText(page, "bubble");
    page.layers.push(a, b);
    const ui = studio([first, page], {
      _id: "t", status: "answered", outputs: [], settings: {},
      operations: [done("inspectLayer", "Bulle"), done("validateLayout", "Conflit"), done("inspectLayer", "Supprimé")],
      trace: { cards: [], locations: [[b.id], [a.id, b.id], ["absent"]].map(layerIds => ({ pageId: page.id, layerIds })) },
    });
    await act(async () => fireEvent.click(ui.getByRole("button", { name: /3 étapes/ })));
    expect(ui.getByText("Supprimé").closest("button")).toBeNull();
    const layer = ui.getByRole("button", { name: /Lecture du calque.*Voir sur le canevas/ });
    fireEvent.mouseEnter(layer);
    expect(ui.preview.page.id).toBe(first.id);
    expect(ui.outlines()).toHaveLength(0);
    fireEvent.click(layer);
    expect(ui.preview.editor.layer.id).toBe(b.id);
    expect(ui.preview.page.id).toBe(page.id);
    const conflict = ui.getByRole("button", { name: /chevauchements.*Voir sur le canevas/ });
    fireEvent.mouseEnter(conflict);
    expect(ui.outlines()).toHaveLength(2);
    expect(ui.preview.editor.layer.id).toBe(b.id);
    fireEvent.mouseLeave(conflict);
    expect(ui.outlines()).toHaveLength(0);
    fireEvent.focus(conflict);
    expect(ui.outlines()).toHaveLength(2);
    fireEvent.blur(conflict);
    expect(ui.outlines()).toHaveLength(0);
    fireEvent.click(conflict);
    expect(ui.preview.editor.selectedLayers.map(l => l.id)).toEqual([a.id, b.id]);
    expect(ui.preview.editor.canUndo).toBe(false);
    expect(ui.preview.editor.comic).toBe(ui.initialDraft.comic);
    expect(ui.mutations).toEqual([]);
  } finally { restore(); }
});

test("une modification rouvre l’aperçu masqué à la bonne position, même sur une nouvelle page", async () => {
  const restore = setupCanvas();
  try {
    const page = newPage("Ouverture");
    const bubble = newText(page, "bubble");
    page.layers.push(bubble);
    const other = newPage("Prologue");
    const ui = studio([page, other], {
      _id: "t", requestId: "test", status: "ready", settings: {}, outputs: [], scope: { active: page.id, selection: [] },
      operations: [done("inspectPage", "Prologue"), {
        ...done("repairPlan", "Proposition"), repair: "model", correctedCommands: [2],
      }],
      trace: { cards: [], locations: [{ pageId: other.id, layerIds: [] }] },
      plan: JSON.stringify({ message: "Suite", commands: [
        { tool: "updateLayer", pageId: page.id, id: bubble.id, patch: { x: 70 } },
        { tool: "createPage", pageId: "new", width: 900, height: 1200, name: "Suite" },
        { tool: "addText", pageId: "new", id: "caption", text: "Départ", bounds: { x: 12, y: 30, width: 230, height: 80 } },
      ] }),
    });
    await act(async () => {});
    const header = ui.getByRole("button", { name: /Plan de travail/ });
    expect(header.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(header);
    expect(header.getAttribute("aria-expanded")).toBe("false");
    act(() => ui.proposal.togglePreview());
    expect(ui.preview.showing).toBeUndefined();
    await act(async () => fireEvent.click(ui.getByRole("button", { name: /2 étapes effectuées.*1 correction automatique/ })));
    fireEvent.click(ui.getByRole("button", { name: /Correction par l’agent.*Voir sur le canevas/ }));
    expect(ui.preview.page.name).toBe("Suite");
    expect(ui.outlines()[0].getAttribute("x")).toBe("12");
    fireEvent.click(ui.getByRole("button", { name: /Texte.*Suite.*Voir sur le canevas/ }));
    expect(ui.preview.page.name).toBe("Suite");
    expect(ui.preview.readOnly).toBe(true);
    expect(ui.outlines()[0].getAttribute("x")).toBe("12");
    fireEvent.click(ui.getByRole("button", { name: /Déplacement.*Voir sur le canevas/ }));
    expect(ui.preview.page.id).toBe(page.id);
    expect(ui.outlines()[0].getAttribute("x")).toBe("70");
    fireEvent.click(ui.getByRole("button", { name: /Lecture de la planche.*Prologue/ }));
    expect(ui.preview.page.id).toBe(other.id);
    expect(ui.preview.showing).toBeUndefined();
    expect(ui.preview.editor.comic).toBe(ui.initialDraft.comic);
    expect(ui.preview.editor.layer).toBeUndefined();
    expect(ui.mutations).toEqual([]);
  } finally { restore(); }
});

test("les illustrations suivent les identifiants réels et leur ordre d’origine après application partielle", () => {
  const page = newPage("Renommée");
  const frame = newPanel(page);
  page.layers.push(frame);
  const plan = { commands: ["a", "b"].map(id => ({ tool: "generateImage", pageId: page.id, id })) };
  const turn = { status: "applied", excluded: ["0"], trace: { links: {
    pages: [], layers: [{ alias: "b", id: frame.id }],
  } } };
  const targets = traceTargets(turn, [page], plan);
  expect(targets.images.has(1)).toBe(false);
  expect(targets.images.get(2)).toMatchObject({ pageId: page.id, layerIds: [frame.id] });
  expect(targets.correction([0])).toBeUndefined();
  expect(targets.correction([0, 1])).toEqual(targets.images.get(2));
  expect(traceTargets(turn, [], plan).images.size).toBe(0);
  const legacy = { ...turn, trace: undefined };
  const changed = { ...page, layers: [...page.layers, { ...newPanel(page), id: "b" }] };
  expect(traceTargets(legacy, [changed], plan).images.size).toBe(0);
});
