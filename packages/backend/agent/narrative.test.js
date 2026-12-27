import { seedFile } from "../testing/objects";
import { afterEach, expect, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { agent, draftKey, provider, restoreMocks, routerPlanSchema, routerStream, routerText, sendArgs, setup } from "./fixtures";
import { maxNarrativeExcerpt, maxNarrativeSummary } from "./narrative";

afterEach(restoreMocks);

function context(ids, active = ids.at(-1)) {
  return JSON.stringify({
    ...JSON.parse(sendArgs.context), active,
    pages: ids.map((id) => ({ id, name: id, width: 1000, height: 1400 })),
  });
}
function entry(pageId, letter = "a") {
  return { pageId, fingerprint: letter.repeat(64), illustrated: false, excerpt: "Le quai" };
}
const request = (narrative, extra = {}) => ({ ...sendArgs, narrative, requestId: crypto.randomUUID(), ...extra });
const savePreview = (t, ownerId, key = draftKey) => t.run(async (ctx) => ctx.db.insert("agentFiles", {
  ownerId, draftKey: key, pending: true,
  storage: await seedFile(ctx, new Blob(["aperçu"], { type: "image/jpeg" })),
}));

test("après le 400 Vertex, la reprise consulte les quatre pages avec les outils et prépare la cinquième", async () => {
  const { alice, t, queued, state } = await setup();
  const pages = ["p1", "p2", "p3", "p4"];
  const narrative = [];
  for (const id of pages) narrative.push({ ...entry(id), illustrated: true, preview: await savePreview(t, "alice") });
  const frames = pages.map((_, i) => ({ id: "c" + i }));
  const memory = pages.map((_, i) => ({ page: i + 1, summary: "Scène " + (i + 1) }));
  const commands = [
    { tool: "createPage", pageId: "p5", name: "Les conduits", width: 1000, height: 1400 },
    { tool: "createLayout", pageId: "p5", layout: "grid", frames },
    ...frames.map(({ id }) => ({ tool: "generateImage", pageId: "p5", id, prompt: "Le drone dans les conduits" })),
  ];
  const drawings = provider({ message: "La révélation d’Iris", commands, memory });
  const raw = JSON.stringify({ error: { code: 400, message: "Request contains an invalid argument.", status: "INVALID_ARGUMENT" } });
  globalThis.fetch.mockResolvedValueOnce(Response.json({
    error: { code: 400, message: "Provider returned error", metadata: { provider_name: "Google", raw } },
  }, { status: 400 }));
  const text = "Continuons avec la page 5. Fais revenir le drone aperçu page 1. Prépare quatre cases.";
  const id = await alice.mutation(agent.turns.send, request(narrative, { context: context(pages), text }));
  await queued.shift()();
  const failed = (await state()).turns[0];
  expect(failed).toMatchObject({ status: "failed", calls: 1, retryPages: 4 });
  expect(failed.error).toContain("Google Vertex");
  expect(failed.error).toContain("INVALID_ARGUMENT");
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  expect(queued).toHaveLength(0);

  // Old turns marked for a tool-less retry must now follow the normal tool loop.
  await t.run((ctx) => ctx.db.patch(id, {
    step: 2, calls: 3, openRouterCompatibility: true,
    error: "OpenRouter a refusé la demande sans motif identifié (400).",
  }));
  globalThis.fetch.mockResolvedValueOnce(routerStream({ role: "assistant", tool_calls: [{
    index: 0, id: "inspect4", type: "function",
    function: { name: "inspectPage", arguments: JSON.stringify({ pageId: "p4", offset: 0 }) },
  }] }));
  await alice.mutation(agent.turns.resume, { id });
  while (queued.length) await queued.shift()();
  const [input, init] = globalThis.fetch.mock.calls[1];
  const retry = await new Request(input, init).json();
  const parts = retry.messages[1].content;
  expect(JSON.parse(parts[0].text)).toMatchObject({ request: text, narrativeMemory: { toSummarize: [1, 2, 3, 4] } });
  expect(parts.filter((p) => p.image_url?.url.startsWith("https://files.test/"))).toHaveLength(4);
  expect(routerPlanSchema(retry).required).toContain("memory");
  expect(retry.tools.map(t => t.function.name)).toContain("getPagePreview");
  expect(retry.tools.map(t => t.function.name)).toContain("inspectPage");
  expect(JSON.stringify(parts)).toContain("getPagePreview 4");
  const final = await new Request(...globalThis.fetch.mock.calls[2]).json();
  expect(final.tools).toEqual(retry.tools);
  expect(final.response_format).toBeUndefined();
  expect(final.messages.at(-1)).toMatchObject({ role: "tool", tool_call_id: "inspect4" });
  expect(JSON.parse(routerText(final.messages.at(-1))).page.id).toBe("p4");
  const result = await state();
  expect(result.turns[0]).toMatchObject({
    status: "approval", activity: ["Lecture de la planche"], calls: 5, spent: 0.02, tokens: 300, attachments: [],
  });
  expect(JSON.parse(result.turns[0].plan).commands).toEqual(commands);
  expect(result.memory.map((p) => p.summary)).toEqual(memory.map((m) => m.summary));
  expect(drawings).toHaveLength(0);
});

test("l’activation de la mémoire est enregistrée par conversation et respectée à l’envoi", async () => {
  const { alice, bob, t, queued } = await setup();
  const main = { draftKey };
  const second = { draftKey, conversationKey: crypto.randomUUID() };
  const { settings } = await alice.query(agent.studio.get, main);
  await alice.mutation(agent.studio.configure, { ...main, settings: { ...settings, includeMemory: false } });
  await alice.mutation(agent.studio.createConversation, second);
  expect((await alice.query(agent.studio.get, main)).settings.includeMemory).toBe(false);
  expect((await alice.query(agent.studio.get, second)).settings).toEqual(settings);
  expect((await bob.query(agent.studio.get, main)).settings.includeMemory).not.toBe(false);
  expect((await alice.query(agent.studio.get, { draftKey: crypto.randomUUID() })).settings).toEqual(settings);
  expect(queued).toHaveLength(0);

  const disabled = await alice.mutation(agent.turns.send, request([entry("p1")]));
  const enabled = await alice.mutation(agent.turns.send, request([entry("p1")], second));
  expect((await t.run((ctx) => ctx.db.get(disabled))).narrative).toBeUndefined();
  expect((await t.run((ctx) => ctx.db.get(enabled))).narrative).toMatchObject([entry("p1")]);
  await alice.mutation(agent.studio.configure, { ...main, settings: { ...settings, includeMemory: true } });
  expect((await alice.query(agent.studio.get, main)).settings.includeMemory).toBe(true);
});

test("la mémoire refuse les fichiers étrangers, pages futures, doublons et dépassements", async () => {
  const { alice, t, queued } = await setup();
  const send = (input, extra) => alice.mutation(agent.turns.send, request(input, extra));
  for (const preview of [await savePreview(t, "bob"), await savePreview(t, "alice", crypto.randomUUID())]) {
    await expect(send([{ ...entry("p1"), preview }])).rejects.toThrow("introuvable");
    expect((await t.run((ctx) => ctx.db.get(preview))).pending).toBe(true);
  }
  await expect(send([entry("p2")], { context: context(["p1", "p2"], "p1") })).rejects.toThrow("invalide");
  await expect(send([entry("p1"), entry("p1")], { context: context(["p1", "p2"]) })).rejects.toThrow("invalide");
  await expect(send([{ ...entry("p1"), excerpt: "a".repeat(maxNarrativeExcerpt + 1) }])).rejects.toThrow("invalide");
  await expect(send([entry("p1", "z")])).rejects.toThrow("invalide");
  expect(queued).toHaveLength(0);
});

test("une réponse tardive n’écrase ni une correction ni une suppression dans un autre fil", async () => {
  const { alice, t, queued, state } = await setup();
  const other = { draftKey, conversationKey: crypto.randomUUID() };
  await alice.mutation(agent.studio.createConversation, other);
  const old = await alice.mutation(agent.turns.send, request([entry("p1"), entry("p2")], { context: context(["p1", "p2"]) }));
  const newer = await alice.mutation(agent.turns.send, request([entry("p1", "b")], other));
  const complete = async (id, notes) => {
    const ticket = { id, step: 0 };
    await t.mutation(internal.agent.steps.take, ticket);
    await t.mutation(internal.agent.steps.complete, {
      ...ticket, plan: JSON.stringify({ message: "OK", commands: [] }), notes,
    });
  };
  await complete(newer, [{ page: 1, summary: "Gare" }, { page: 2, summary: "Page inventée" }]);
  await complete(old, [{ page: 1, summary: "Ancien quai" }, { page: 2, summary: "Trop tard" }]);
  expect((await state()).memory).toMatchObject([{ pageId: "p1", summary: "Gare", fingerprint: "b".repeat(64) }]);
  const changed = await alice.mutation(agent.turns.send, request([entry("p1", "c")]));
  expect((await state()).memory[0].summary).toBeUndefined();
  await alice.mutation(agent.turns.finish, { id: changed, applied: false });
  await alice.mutation(agent.turns.send, request([]));
  expect((await state()).memory).toEqual([]);
  expect(queued.length).toBe(4);
});

test.each(["message", "annotation"])("seules la dernière planche et la page citée par %s guident l’illustration après validation", async (source) => {
  const { alice, t, queued, state } = await setup();
  const preview = await savePreview(t, "alice");
  const second = await savePreview(t, "alice");
  const third = await savePreview(t, "alice");
  const draws = provider({
    message: "La suite", memory: [{ page: 1, summary: "L’héroïne cherche un passage." }],
    commands: [
      { tool: "createPage", pageId: "suite", name: "Suite", width: 1000, height: 1400 },
      { tool: "generateImage", pageId: "suite", id: "c1", prompt: "Le conduit", bounds: { x: 45, y: 45, width: 900, height: 400 } },
    ],
  });
  const narrative = [preview, second, third].map((file, i) => ({
    ...entry("p" + (i + 1)), illustrated: true, preview: file,
  }));
  const text = "Fais revenir le drone de la page 1.";
  const id = await alice.mutation(agent.turns.send, request(narrative, {
    context: context(["p1", "p2", "p3"]),
    ...(source === "message" ? { text } : { text: "", annotations: [{ pageId: "p3", studio: {}, label: "Page 3", text }] }),
  }));
  await queued.shift()();
  const turn = (await state()).turns[0];
  expect(turn).toMatchObject({ status: "approval", attachments: [], calls: 1 });
  expect(turn.plan).not.toContain("memory");
  expect(draws).toHaveLength(0);
  expect((await t.run((ctx) => ctx.db.get(preview))).pending).toBeUndefined();
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await queued.shift()();
  expect(draws).toHaveLength(1);
  expect(draws[0]).toContain("Mémoire narrative · page 1");
  expect(draws[0]).not.toContain("Mémoire narrative · page 2");
  expect(draws[0]).toContain("Mémoire narrative · page 3");
  await t.mutation(internal.agent.keys.removeUser, { ownerId: "alice" });
  expect((await state()).memory).toEqual([]);
  expect(await t.run((ctx) => ctx.db.get(preview))).toBeNull();
});

test("un résumé manuel peut précéder le premier envoi et reste privé et prioritaire", async () => {
  const { alice, bob, queued, state, t } = await setup();
  const first = { draftKey, pageId: "p1", fingerprint: "a".repeat(64), summary: "  Le port  " };
  for (const invalid of [{ pageId: "" }, { fingerprint: "x" }, { summary: " " }, { summary: "x".repeat(maxNarrativeSummary + 1) }]) {
    await expect(alice.mutation(agent.memory.correct, { ...first, ...invalid })).rejects.toThrow();
  }
  await alice.mutation(agent.memory.correct, first);
  await expect(alice.mutation(agent.memory.correct, first)).rejects.toThrow("changé");
  await alice.mutation(agent.memory.correct, { ...first, pageId: "p2", summary: "Le retour" });
  expect(queued).toHaveLength(0);
  expect((await bob.query(agent.studio.get, { draftKey })).memory).toEqual([]);
  expect((await state()).memory).toMatchObject([
    { pageId: "p1", summary: "Le port", corrected: true }, { pageId: "p2", summary: "Le retour", corrected: true },
  ]);
  const id = await alice.mutation(agent.turns.send, request([entry("p1")], { context: context(["p1", "p2"], "p1") }));
  expect((await t.run((ctx) => ctx.db.get(id))).narrative).toMatchObject([{ summary: "Le port", corrected: true }]);
  expect((await state()).memory[1].summary).toBe("Le retour");
});

test("un extrait modifié pendant la génération garde son résumé et seul l’aperçu à jour est réutilisé", async () => {
  const { alice, queued, state, t } = await setup();
  const preview = await savePreview(t, "alice");
  provider({ message: "OK", commands: [], memory: [{ page: 1, summary: "Trop tard" }] });
  await alice.mutation(agent.turns.send, request([{ ...entry("p1"), illustrated: true, preview }]));
  const edit = { draftKey, pageId: "p1", fingerprint: "a".repeat(64), previousFingerprint: "a".repeat(64), summary: "Iris" };
  await alice.mutation(agent.memory.correct, edit);
  await queued.shift()();
  expect((await state()).memory[0]).toMatchObject({ summary: "Iris", corrected: true, preview });

  const revised = { ...edit, fingerprint: "b".repeat(64), previous: edit.summary, summary: "Iris repart." };
  await alice.mutation(agent.memory.correct, revised);
  expect((await state()).memory[0]).toEqual({
    pageId: "p1", fingerprint: revised.fingerprint, summary: revised.summary, corrected: true,
  });
  await expect(alice.mutation(agent.memory.correct, { ...revised, previous: revised.summary })).rejects.toThrow("changé");
});

test("les corrections sont privées, versionnées et prioritaires dans les autres conversations", async () => {
  const { alice, bob, queued, state, t } = await setup();
  provider({ message: "OK", commands: [], memory: [{ page: 1, summary: "Le quai" }] });
  await alice.mutation(agent.turns.send, request([entry("p1")]));
  await queued.shift()();
  const correction = {
    draftKey, pageId: "p1", fingerprint: "a".repeat(64), previous: "Le quai", summary: "Iris surveille la gare.",
  };
  await expect(bob.mutation(agent.memory.correct, correction)).rejects.toThrow("changé");
  await expect(alice.mutation(agent.memory.correct, { ...correction, fingerprint: "b".repeat(64) })).rejects.toThrow("changé");
  await alice.mutation(agent.memory.correct, correction);
  await expect(alice.mutation(agent.memory.correct, correction)).rejects.toThrow("changé");
  const other = { draftKey, conversationKey: crypto.randomUUID() };
  await alice.mutation(agent.studio.createConversation, other);
  const next = await alice.mutation(agent.turns.send, request([entry("p1")], other));
  const turn = await t.run((ctx) => ctx.db.get(next));
  expect(turn.narrative[0]).toMatchObject({ corrected: true, summary: correction.summary });
  await queued.shift()();
  expect((await state()).memory[0].summary).toBe(correction.summary);
  const revised = { ...entry("p1", "c"), excerpt: "Le train arrive." };
  const id = await alice.mutation(agent.turns.send, request([revised]));
  const saved = { fingerprint: revised.fingerprint, corrected: true, summary: correction.summary };
  expect((await state()).memory[0]).toMatchObject(saved);
  expect((await t.run((ctx) => ctx.db.get(id))).narrative[0]).toMatchObject({ ...saved, excerpt: revised.excerpt });
  await queued.shift()();
  const input = await new Request(...globalThis.fetch.mock.calls.at(-1)).json();
  const { narrativeMemory } = JSON.parse(input.messages[1].content[0].text);
  expect(narrativeMemory.pages[0]).toMatchObject({ corrected: true, summary: correction.summary });
  expect(narrativeMemory.toSummarize).toEqual([]);
});

test("une planche temporairement vide conserve son résumé manuel jusqu’à sa suppression", async () => {
  const { alice, state, t } = await setup();
  await alice.mutation(agent.memory.correct, {
    draftKey, pageId: "p1", fingerprint: "a".repeat(64), summary: "Le quai",
  });
  const empty = await alice.mutation(agent.turns.send, request([]));
  expect((await t.run((ctx) => ctx.db.get(empty))).narrative).toEqual([]);
  expect((await state()).memory[0].summary).toBe("Le quai");
  await alice.mutation(agent.turns.finish, { id: empty, applied: false });
  const restored = await alice.mutation(agent.turns.send, request([entry("p1", "b")]));
  expect((await t.run((ctx) => ctx.db.get(restored))).narrative[0].summary).toBe("Le quai");
  await alice.mutation(agent.turns.finish, { id: restored, applied: false });
  await alice.mutation(agent.turns.send, request([], { context: context(["p2"]) }));
  expect((await state()).memory).toEqual([]);
});
