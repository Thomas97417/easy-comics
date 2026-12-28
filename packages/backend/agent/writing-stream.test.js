import { afterEach, expect, spyOn, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { planRequest } from "../convex/agent/planner";
import { trackPlanning } from "../convex/agent/progress";
import { writingStream } from "../convex/agent/writingStream";
import { agent, draftKey, restoreMocks, routerChunk, sendArgs, setup } from "./fixtures";
import { defaultOptions } from "./models";

afterEach(restoreMocks);
const chapter = JSON.stringify({
  summary: "Scénario source", threads: [{ id: "main", name: "Quête", color: "coral" }], beats: [], links: [],
});
const workspace = { chapter, chapterNumber: 1 };
const base = { _id: "test", settings: defaultOptions, costKnown: true, spent: 0, workspace, cards: [] };
const start = (toolCallId, toolCallName) => ({ type: "TOOL_CALL_START", toolCallId, toolCallName });
const args = (toolCallId, delta) => ({ type: "TOOL_CALL_ARGS", toolCallId, delta });
const end = toolCallId => ({ type: "TOOL_CALL_END", toolCallId });
const opening = '{"scope":"chapter","nodes":[{"id":"new:privé","title":"L’alarme","body":"La si';
const closing = 'rène retentit."}]}';

test("les vrais fragments OpenRouter font apparaître le texte de la carte avant la fin de l’appel", async () => {
  const updates = [];
  const drafts = [];
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(new Response(
    routerChunk({ role: "assistant", tool_calls: [{ index: 0, id: "appel-privé", type: "function",
      function: { name: "proposeStoryChanges", arguments: opening } }] }, null) +
    routerChunk({ tool_calls: [{ index: 0, function: { arguments: closing } }] }, "tool_calls",
      { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150, cost: .01 }) + "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } },
  ));
  await planRequest("test", base, "{}", JSON.parse(sendArgs.context), [], async progress => {
    updates.push(progress);
    return true;
  }, false, undefined, { boards: { chapter }, drafts });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(updates.some(u => u.planningUsage.writing?.[0].items[0].text === "La si" && !u.operations.length)).toBe(true);
  expect(updates.at(-1)).toMatchObject({ calls: 1, tokens: 150, planningUsage: { writing: [
    { scope: "chapter", prepared: true, items: [{ title: "L’alarme", text: "La sirène retentit." }] },
  ] } });
  expect(drafts).toMatchObject([{ scope: "chapter" }]);
  expect(JSON.stringify(updates)).not.toMatch(/privé|Scénario source/);
});

test("deux écritures imbriquées restent indépendantes, sans décision possible, et disparaissent en cas d’échec", async () => {
  const { t, alice, state } = await setup();
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, workspace });
  const ticket = { id, step: 0 };
  const { turn, boards } = await t.mutation(internal.agent.steps.take, ticket);
  const track = trackPlanning(turn, update => t.mutation(internal.agent.steps.progress, { ...ticket, ...update }), { boards });
  await track.onConfig({ phase: "beforeModel" });
  await track.onChunk({}, start("privé-1", "proposeStoryChanges"));
  await track.onChunk({}, args("privé-1", opening));
  await track.onChunk({}, start("privé-2", "proposeReferences"));
  await track.onChunk({}, args("privé-2", '{"cards":[{"kind":"character","number":0,"name":"Lou","description":"Une navi'));
  const [live] = (await state()).turns;
  expect(live.planningUsage.writing).toEqual([
    { scope: "chapter", prepared: false, earlier: 0, items: [{ label: "Carte", title: "L’alarme", text: "La si" }] },
    { scope: "references", prepared: false, earlier: 0, items: [{ label: "Personnage", title: "Lou", text: "Une navi" }] },
  ]);
  expect(live.storyProposals).toBeUndefined();
  expect(live.plan).toBeUndefined();
  expect(JSON.stringify(live)).not.toMatch(/privé|Scénario source/);
  await expect(alice.mutation(agent.storyReview.decide, { id, draftKey, scope: "references", apply: true }))
    .rejects.toThrow("introuvable");
  await track.onChunk({}, args("privé-1", closing));
  await track.onChunk({}, args("privé-2", 'gatrice."},{"kind":"style","name":"Encre","description":"Noir et blanc"}]}'));
  await track.onChunk({}, end("privé-2"));
  await track.onChunk({}, end("privé-1"));
  expect((await state()).turns[0].planningUsage.writing).toMatchObject([
    { items: [{ text: "La sirène retentit." }] },
    { items: [{ text: "Une navigatrice." }, { label: "Style", title: "Encre", text: "Noir et blanc" }] },
  ]);
  await t.mutation(internal.agent.steps.fail, { ...ticket, error: "Réponse incomplète" });
  const [failed] = (await state()).turns;
  expect(failed.planningUsage.writing).toBeUndefined();
  expect(JSON.stringify(failed)).not.toMatch(/navigatrice|sirène|L’alarme/);
});

test("les lectures, les trames indisponibles et les champs techniques restent hors du brouillon", async () => {
  const updates = [];
  const track = trackPlanning(base, async update => { updates.push(update); return true; }, { boards: { chapter } });
  await track.onConfig({ phase: "beforeModel" });
  await track.onChunk({}, start("1", "readStoryNodes"));
  await track.onChunk({}, args("1", opening));
  await track.onChunk({}, start("2", "proposeStoryChanges"));
  await track.onChunk({}, args("2", opening.replace("chapter", "series")));
  expect(updates.every(update => !update.planningUsage.writing)).toBe(true);
  const input = { scope: "chapter", nodes: [{ id: "privé", title: "Éclipse", pageId: "privé", prompt: "privé" }] };
  await track.onChunk({}, start("3", "proposeStoryChanges"));
  await track.onChunk({}, { ...end("3"), input });
  expect(updates.at(-1).planningUsage.writing[0].items).toEqual([{ label: "Carte", title: "Éclipse", text: "" }]);
  await track.onBeforeToolCall({}, { toolCallId: "3", toolName: "proposeStoryChanges", args: input });
  await track.onAfterToolCall({}, { toolCallId: "3", ok: true, result: { error: "Carte inconnue" }, duration: 1 });
  expect(updates.at(-1).planningUsage.writing).toBeUndefined();
  expect(JSON.stringify(updates)).not.toMatch(/privé|L’alarme|La si/);
});

test("l’aperçu d’un autre chapitre omet le fil principal déjà présent", () => {
  const writing = writingStream({ chapter });
  writing.executing("1", "proposeStoryChanges", {
    scope: "chapter", targetChapter: 2, threads: [{ id: "main", name: "Quête" }, { id: "second", name: "Le secret" }],
    nodes: [{ id: "scene", title: "Un indice" }],
  });
  expect(writing.groups[0].items.map(item => item.title)).toEqual(["Chapitre 2", "Le secret", "Un indice"]);
});

test("une longue révision garde la fin du texte visible et un refus rétablit le lot précédent", () => {
  const writing = writingStream({ series: chapter });
  const tool = "proposeStoryChanges";
  const summary = "Début " + "🌊".repeat(9000) + " fin";
  writing.executing("1", tool, { scope: "series", summary });
  writing.finish("1", true);
  const [first] = writing.groups;
  expect(first).toMatchObject({ scope: "series", prepared: true, earlier: 0 });
  expect(first.items[0].text.length).toBeLessThanOrEqual(16000);
  expect(first.items[0].text.startsWith("…🌊")).toBe(true);
  expect(first.items[0].text.endsWith(" fin")).toBe(true);
  const nodes = [1, 2, 3].map(n => ({ title: "Carte " + n, body: "A".repeat(6000) }));
  writing.executing("2", tool, { scope: "series", nodes });
  expect(writing.groups).toMatchObject([{ prepared: false, earlier: 1, items: [{ title: "Carte 2" }, { title: "Carte 3" }] }]);
  writing.finish("2", false);
  expect(writing.groups).toEqual([first]);
});
