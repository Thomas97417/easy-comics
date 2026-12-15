import { afterEach, expect, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { agent, draftKey, provider, restoreMocks, routerPlanSchema, sendArgs, setup } from "./fixtures";
import { maxNarrativeExcerpt } from "./narrative";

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
  storage: await ctx.storage.store(new Blob(["aperçu"], { type: "image/jpeg" })),
}));

test("après un 400, la reprise conserve les quatre pages et prépare la cinquième sans dessiner", async () => {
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
  const raw = JSON.stringify({ error: { message: "Schema produces a constraint that has too many states. SECRET" } });
  globalThis.fetch.mockResolvedValueOnce(Response.json({
    error: { code: 400, message: "Provider returned error", metadata: { raw } },
  }, { status: 400 }));
  const text = "Continuons avec la page 5. Fais revenir le drone aperçu page 1. Prépare quatre cases.";
  const id = await alice.mutation(agent.turns.send, request(narrative, { context: context(pages), text }));
  await queued.shift()();
  const failed = (await state()).turns[0];
  expect(failed).toMatchObject({ status: "failed", calls: 1, compatibleRetry: { pages: 4 } });
  expect(failed.error).toContain("schéma");
  expect(failed.error).not.toContain("SECRET");
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  expect(queued).toHaveLength(0);

  // Simulate a turn that failed three times before compatibility mode existed.
  await t.run((ctx) => ctx.db.patch(id, {
    step: 2, calls: 3, openRouterCompatibility: undefined,
    error: "OpenRouter a refusé la demande sans motif identifié (400).",
  }));
  expect((await state()).turns[0].compatibleRetry).toEqual({ pages: 4 });
  await alice.mutation(agent.turns.resume, { id });
  await queued.shift()();
  const [input, init] = globalThis.fetch.mock.calls[1];
  const retry = await new Request(input, init).json();
  const parts = retry.messages[1].content;
  expect(JSON.parse(parts[0].text)).toMatchObject({ request: text, narrativeMemory: { toSummarize: [1, 2, 3, 4] } });
  expect(parts.filter((p) => p.image_url?.url.startsWith("data:image/jpeg;base64,"))).toHaveLength(4);
  expect(routerPlanSchema(retry).required).toContain("memory");
  expect(Object.keys(retry).sort()).toEqual(["max_tokens", "messages", "model", "response_format"]);
  expect(retry).toMatchObject({ model: "google/gemini-3.5-flash", response_format: { type: "json_object" } });
  expect(retry.messages[0].content).not.toContain("inspectPage");
  expect(JSON.stringify(parts)).not.toContain("getPagePreview");
  const result = await state();
  expect(result.turns[0]).toMatchObject({ status: "approval", calls: 4, spent: 0.01, tokens: 150, attachments: [] });
  expect(JSON.parse(result.turns[0].plan).commands).toEqual(commands);
  expect(result.memory.map((p) => p.summary)).toEqual(memory.map((m) => m.summary));
  expect(drawings).toHaveLength(0);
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

test("seules la dernière planche et la page citée guident l’illustration après validation", async () => {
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
  const id = await alice.mutation(agent.turns.send, request(narrative, {
    context: context(["p1", "p2", "p3"]), text: "Fais revenir le drone de la page 1.",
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
  await alice.mutation(agent.turns.send, request([entry("p1", "c")]));
  expect((await state()).memory[0].corrected).toBeUndefined();
});
