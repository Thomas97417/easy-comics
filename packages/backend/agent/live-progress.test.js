import { afterEach, expect, spyOn, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { planRequest } from "../convex/agent/planner";
import { trackPlanning } from "../convex/agent/progress";
import { agent, respond, restoreMocks, routerChunk, routerPlanSchema, sendArgs, setup, toolCalls } from "./fixtures";
import { defaultOptions } from "./models";

afterEach(restoreMocks);

const creativeNote = "Je resserre le cadrage pour accentuer la surprise.";
const layout = { tool: "createLayout", pageId: "p1", layout: "split", frames: [{ id: "a" }, { id: "b" }] };
const image = { tool: "generateImage", pageId: "p1", id: "a", prompt: "Dessin privé", scene: "Résumé privé" };
const first = { creativeNote, message: "Deux cases", nextStep: "continue", commands: [layout, image] };
const base = { _id: "test", settings: defaultOptions, costKnown: true, spent: 0 };
const chunk = delta => ({ type: "TEXT_MESSAGE_CONTENT", delta });

test("l’annonce d’un outil précède son exécution sans publier les arguments ni créer d’étape fictive", async () => {
  const updates = [];
  const track = trackPlanning(base, async update => { updates.push(update); return true; });
  const toolCallId = "id-privé";
  await track.onConfig({ phase: "beforeModel" });
  await track.onChunk({}, { type: "TOOL_CALL_START", toolCallName: "repairPlan", toolCallId });
  expect(updates).toHaveLength(1);
  await track.onChunk({}, { type: "TOOL_CALL_START", toolCallName: "proposeChanges", toolCallId });
  await track.onChunk({}, { type: "TOOL_CALL_ARGS", toolCallId, delta: JSON.stringify(first) });
  expect(updates.at(-1)).toMatchObject({ planningUsage: { preparingTool: "proposeChanges" }, operations: [], partial: "" });
  await track.onBeforeToolCall({}, { toolCallId, toolName: "proposeChanges", args: { plan: JSON.stringify(first) } });
  expect(updates.at(-1).planningUsage.preparingTool).toBeUndefined();
  await track.onAfterToolCall({}, { toolCallId, duration: 5, ok: true, result: { valid: true, commands: 2, images: 1 } });
  expect(updates.at(-1).operations).toMatchObject([{ tool: "proposeChanges", toolCall: true, status: "done" }]);
  expect(JSON.stringify(updates)).not.toMatch(/privé|pageId|creativeNote|cadrage|commands|prompt/);
});

test("les choix et le brouillon progressent dans le même appel sans divulguer le contenu des commandes", async () => {
  const updates = [];
  const track = trackPlanning(base, async update => { updates.push(update); return true; });
  const now = spyOn(Date, "now").mockReturnValue(0);
  await track.onConfig({ phase: "beforeModel" });
  await track.onChunk({}, { type: "REASONING_MESSAGE_CONTENT", delta: "Réflexion privée" });
  await track.onChunk({}, { type: "TOOL_CALL_ARGS", delta: "Arguments privés" });
  expect(updates).toHaveLength(1);
  await track.onChunk({}, chunk(JSON.stringify(first).slice(0, -2)));
  expect(updates.at(-1)).toMatchObject({
    partial: first.message, calls: 1, planningUsage: { liveNote: creativeNote, draft: { kind: "artwork", detail: "1 page · 2 cases · 1 scène" } },
  });
  await track.onChunk({}, chunk("," + JSON.stringify({ ...image, id: "b" })));
  expect(updates).toHaveLength(2);
  now.mockReturnValue(1000);
  await track.onChunk({}, chunk(',{"tool":"addBubble","pageId":"p1","text":"Dialogue privé"}'));
  expect(updates.at(-1).planningUsage.draft).toEqual({ kind: "lettering", detail: "1 page · 2 cases · 2 scènes · 1 bulle" });
  await track.onChunk({}, chunk(',{"tool":"addEffect","pageId":"p2"}]}'));
  await track.onChunk({}, { type: "TEXT_MESSAGE_END" });
  expect(updates.at(-1).planningUsage.draft).toEqual({ kind: "graphics", detail: "2 pages · 2 cases · 2 scènes · 1 bulle · 1 effet" });
  expect(JSON.stringify(updates)).not.toMatch(/privé|pageId|commands|prompt/);
  expect(updates.every(update => update.calls === 1)).toBe(true);
});

test("la réponse se complète à côté du choix créatif et publie le dernier fragment sans attendre", async () => {
  const updates = [];
  const track = trackPlanning(base, async update => { updates.push(update); return true; });
  const now = spyOn(Date, "now").mockReturnValue(0);
  await track.onConfig({ phase: "beforeModel" });
  await track.onChunk({}, chunk('{"creativeNote":"' + creativeNote + '","message":"Le quai'));
  expect(updates.at(-1)).toMatchObject({ partial: "Le quai", planningUsage: { liveNote: creativeNote } });
  now.mockReturnValue(250);
  await track.onChunk({}, chunk(' est vide'));
  expect(updates.at(-1).partial).toBe("Le quai est vide");
  await track.onChunk({}, chunk('.","commands":[]}'));
  expect(updates.at(-1).partial).toBe("Le quai est vide");
  await track.onChunk({}, { type: "TEXT_MESSAGE_END" });
  expect(updates.at(-1).partial).toBe("Le quai est vide.");
  expect(updates.every(update => update.calls === 1)).toBe(true);
});

test("le flux OpenRouter simulé montre la note avant la fin puis conserve le plan sans métadonnées", async () => {
  const updates = [];
  const plan = { ...first, nextStep: "finish" };
  const json = JSON.stringify(plan);
  const offset = json.indexOf('"message"');
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(new Response(
    routerChunk({ content: "Proposition :\n```json\n" + json.slice(0, offset) }, null) +
    routerChunk({ content: json.slice(offset) + "\n```" }, "stop") + "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } },
  ));
  const result = await planRequest("test", base, "{}", JSON.parse(sendArgs.context), [], async progress => {
    updates.push(progress);
    return true;
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(updates.some(u => u.planningUsage.liveNote === creativeNote && !u.partial && !u.planningUsage.draft)).toBe(true);
  expect(updates.some(u => u.partial === first.message && u.planningUsage.liveNote === creativeNote)).toBe(true);
  expect(updates.some(u => u.planningUsage.draft?.detail.includes("1 scène"))).toBe(true);
  expect(result.plan).toEqual({ message: first.message, commands: first.commands });
  expect(result.operations[0]).toMatchObject({ creativeNote, status: "done" });
  expect(JSON.stringify(updates)).not.toMatch(/privé|prompt|pageId/);
});

test("les notes suivent les étapes validées et restent hors des entrées du modèle suivant", async () => {
  const { alice, state, queued } = await setup();
  const next = { creativeNote: "Je coupe la scène sur un silence.", message: "La suite", commands: [{ ...image, id: "b" }] };
  const calls = respond(toolCalls(["inspectPage", { pageId: "p1", offset: 0 }]), first, next);
  await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  expect((await state()).turns[0].operations[0]).toMatchObject({ toolCall: true, tool: "inspectPage" });
  while (calls.length < 2 && queued.length) await queued.shift()();
  const [saved] = (await state()).turns;
  expect(saved).toMatchObject({ status: "planning", savedStages: 1 });
  expect(saved.operations.at(-1).creativeNote).toBe(creativeNote);
  expect(saved.partial).toBeUndefined();
  expect(saved.planningUsage.liveNote).toBeUndefined();
  expect(saved.planningUsage.draft).toBeUndefined();
  expect(saved.plan).toBeUndefined();
  while (queued.length) await queued.shift()();
  const [ready] = (await state()).turns;
  expect(ready.status).toBe("approval");
  expect(ready.operations.flatMap(op => op.creativeNote ?? [])).toEqual([creativeNote, next.creativeNote]);
  expect(ready.plan).not.toContain("creativeNote");
  expect(ready.planningUsage.draft).toBeUndefined();
  expect(calls).toHaveLength(3);
  expect(Object.keys(routerPlanSchema(calls[0]).properties)[0]).toBe("creativeNote");
  expect(JSON.stringify(calls[2])).not.toContain(creativeNote);
});

test("après une interruption seul le bilan du brouillon est archivé et le compteur repart à zéro", async () => {
  const { t, alice, state } = await setup();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  const ticket = { id, step: 0 };
  const { turn } = await t.mutation(internal.agent.steps.take, ticket);
  const track = trackPlanning(turn, update => t.mutation(internal.agent.steps.progress, { ...ticket, ...update }));
  await track.onConfig({ phase: "beforeModel" });
  await track.onChunk({}, chunk(JSON.stringify(first).slice(0, -2)));
  await t.mutation(internal.agent.steps.fail, { ...ticket, error: "Réponse incomplète" });
  const [failed] = (await state()).turns;
  expect(failed.planningUsage.draft.detail).toContain("1 scène");
  expect(failed.savedStages).toBeUndefined();
  expect(JSON.stringify(failed)).not.toMatch(/privé|cadrage|creativeNote/);
  await alice.mutation(agent.turns.resume, { id });
  expect((await state()).turns[0].planningUsage).toBeUndefined();
  const { page } = await alice.query(agent.studio.attempts, { id, image: 0, paginationOpts: { cursor: null, numItems: 5 } });
  expect(page[0].planningUsage.draft.detail).toContain("1 scène");
});
