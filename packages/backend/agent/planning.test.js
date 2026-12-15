import { afterEach, expect, spyOn, test } from "bun:test";
import sharp from "sharp";
import { internal } from "../convex/_generated/api";
import { planRequest } from "../convex/agent/planner";
import { agent, draftKey, restoreMocks, routerChunk, routerStream, sendArgs, setup } from "./fixtures";
import { defaultOptions, maxPlanningCalls } from "./models";

afterEach(restoreMocks);

const bounds = { x: 10, y: 30, width: 240, height: 100 };
const context = {
  ...JSON.parse(sendArgs.context),
  layers: [
    { id: "speech", name: "Dialogue", text: "Bonjour", kind: "bubble", locked: false, bounds },
    { id: "other", name: "Réponse", text: "Salut", kind: "bubble", locked: true, bounds },
  ],
  selection: ["speech"],
};
const plan = {
  message: "Bulle déplacée",
  commands: [{ tool: "updateLayer", pageId: "p1", id: "speech", patch: { x: 280, text: null, bubbleTail: null } }],
};

function toolCalls(...calls) {
  return {
    role: "assistant",
    tool_calls: calls.map(([name, args], index) => ({
      index, id: "call_" + name, type: "function", function: { name, arguments: JSON.stringify(args) },
    })),
  };
}

test("les outils examinent le brouillon, simulent une correction et additionnent les appels avant application", async () => {
  const { alice, state, queued } = await setup();
  const settings = { ...defaultOptions, role: "lettering" };
  await alice.mutation(agent.studio.configure, { draftKey, settings });
  const requests = [];
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const body = await new Request(input, init).json();
    requests.push(body);
    if (requests.length === 1) return routerStream(toolCalls(
      ["inspectPage", { pageId: "p1", offset: 0 }],
      ["inspectSelection", { offset: 0 }],
      ["inspectLayer", { id: "other" }],
    ));
    if (requests.length === 2) return routerStream(toolCalls(
      ["validateLayout", { boxes: [{ id: "speech", bounds }] }],
      ["measureText", { text: "Bonjour", fontSize: 24, width: 240, height: 100 }],
      ["proposeChanges", { ...plan, commands: [{ ...plan.commands[0], id: "other" }] }],
    ), 0.02);
    return routerStream({ content: JSON.stringify(plan) }, 0.03);
  });
  await alice.mutation(agent.turns.send, { ...sendArgs, context: JSON.stringify(context) });
  await queued.shift()();
  const turn = (await state()).turns[0];
  expect(turn).toMatchObject({ status: "ready", calls: maxPlanningCalls, tokens: 450, costKnown: true, settings });
  expect(turn.spent).toBeCloseTo(0.06);
  expect(turn.partial).toBeUndefined();
  expect(turn.activity).toContain("Vérification de la proposition · à revoir");
  expect(JSON.parse(turn.plan).commands[0].patch).toEqual({ x: 280 });
  expect(requests).toHaveLength(3);
  const [first, second, final] = requests;
  expect(first.messages[0].content).toContain("spécialiste du lettrage");
  expect(first.messages[1].content).not.toContain("Salut");
  expect(first.tools.map((t) => t.function.name)).not.toContain("getPagePreview");
  const schema = JSON.stringify(first.response_format.json_schema.schema);
  expect(schema).toContain("anyOf");
  expect(schema).not.toContain("oneOf");
  expect(schema).not.toContain("generateImage");
  expect(final.tool_choice).toBe("none");
  const result = (body, name) =>
    JSON.parse(body.messages.find((m) => m.tool_call_id === "call_" + name).content);
  expect(result(second, "inspectLayer")).toMatchObject({ editable: false, layer: { text: "Salut" } });
  expect(result(second, "inspectSelection").count).toBe(1);
  expect(result(final, "validateLayout").overlaps).toEqual([["speech", "other"]]);
  expect(result(final, "measureText")).toMatchObject({ fits: true, approximate: true });
  expect(result(final, "proposeChanges")).toMatchObject({ valid: false });
});

test("le coût d’un plan refusé persiste et la reprise conserve le cumul", async () => {
  const { alice, state, queued, t } = await setup();
  const response = spyOn(globalThis, "fetch").mockImplementation(async () =>
    routerStream({ content: JSON.stringify(plan) }, 0.019));
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  expect((await state()).turns[0]).toMatchObject({ status: "failed", spent: 0.019, costKnown: true, calls: 1 });
  await alice.mutation(agent.turns.resume, { id });
  expect(await t.mutation(internal.agent.steps.progress, {
    id, step: 0, calls: 8, tokens: 100, partial: "Ancienne réponse", activity: [], spent: 123, costKnown: true,
  })).toBe(false);
  response.mockImplementation(async () => routerStream({ content: JSON.stringify({ message: "À préciser", commands: [] }) }, 0.011));
  await queued.shift()();
  const turn = (await state()).turns[0];
  expect(turn).toMatchObject({ status: "answered", calls: 2, costKnown: true });
  expect(turn.spent).toBeCloseTo(0.03);
  expect(response).toHaveBeenCalledTimes(2);
});

test("le texte arrive progressivement sans commandes, et l’arrêt interdit l’appel suivant", async () => {
  const updates = [];
  const args = ["test", { settings: defaultOptions, _id: "test", spent: 0, costKnown: true, sources: [] }, "{}", context, []];
  const response = spyOn(globalThis, "fetch").mockImplementation(async () => new Response(
    routerChunk({ content: '{"message":"Bon' }, null) +
    routerChunk({ content: 'jour","commands":[]}' }, "stop") + "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } },
  ));
  expect(await planRequest(...args, async (update) => { updates.push(update); return true; }))
    .toEqual({ message: "Bonjour", commands: [] });
  expect(updates.some((u) => u.partial === "Bon")).toBe(true);
  expect(JSON.stringify(updates)).not.toContain("commands");
  expect(updates.at(-1).costKnown).toBe(false);
  response.mockImplementation(async () => routerStream(toolCalls(["inspectLayer", { id: "speech" }])));
  await expect(planRequest(...args, async (update) => update.calls < 2)).rejects.toThrow();
  expect(response).toHaveBeenCalledTimes(2);
});

test("un zoom ne lit que les pages jointes et le modèle reçoit une vraie image", async () => {
  const page = await sharp({ create: { width: 80, height: 100, channels: 3, background: "blue" } }).png().toBuffer();
  const references = [
    { label: "Pièce jointe", mimeType: "image/png", base64: "AAAA" },
    { label: "Page de référence · Planche A", page: true, mimeType: "image/png", base64: page.toString("base64") },
  ];
  const requests = [];
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    requests.push(await new Request(input, init).json());
    if (requests.length === 1) return routerStream(toolCalls(
      ["getPagePreview", { page: 1, x: 25, y: 30, width: 50, height: 40 }],
    ));
    return routerStream({ content: JSON.stringify({ message: "Détail examiné.", commands: [] }) });
  });
  const turn = { settings: defaultOptions, _id: "test", spent: 0, costKnown: true, sources: [] };
  await planRequest("test", turn, "{}", context, references, async () => true);
  expect(requests).toHaveLength(2);
  const last = requests[1].messages.at(-1);
  const url = last.content.find((part) => part.type === "image_url").image_url.url;
  expect(url).toStartWith("data:image/jpeg;base64,");
  const metadata = await sharp(Buffer.from(url.split(",")[1], "base64")).metadata();
  expect(metadata.width).toBe(metadata.height);
});

test("le scénariste ne peut pas déclencher une illustration même si le modèle ignore son schéma", async () => {
  const { alice, queued, state } = await setup();
  await alice.mutation(agent.studio.configure, { draftKey, settings: { ...defaultOptions, role: "writer" } });
  const response = spyOn(globalThis, "fetch").mockImplementation(async () => routerStream({ content: JSON.stringify({
    message: "Voici une illustration.",
    commands: [{ tool: "generateImage", pageId: "p1", id: "image", prompt: "Portrait", bounds }],
  }) }));
  await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  expect((await state()).turns[0]).toMatchObject({ status: "failed", error: expect.stringContaining("Illustrateur") });
  expect(response).toHaveBeenCalledTimes(1);
});
