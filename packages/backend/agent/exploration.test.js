import { afterEach, expect, test } from "bun:test";
import { seedFile } from "../testing/objects";
import { referenceInputs } from "../convex/agent/references";
import { validatePlan } from "./validate";
import { agent, draftKey, respond, restoreMocks, routerText, sendArgs, setup, toolCalls } from "./fixtures";

afterEach(restoreMocks);

const pages = Array.from({ length: 6 }, (_, i) =>
  ({ id: "p" + (i + 1), name: "Page " + (i + 1), width: 1000, height: 1400 }));
const context = { ...JSON.parse(sendArgs.context), title: "La Cité d’Apex", pages, chapterNumber: 1, memoryScope: "chapter" };
const narrative = pages.map(({ id }, index) => ({
  pageId: id, fingerprint: "a".repeat(64), illustrated: false,
  excerpt: index === 5 ? "Susanne désactive le signal." : "Dialogue privé " + (index + 1),
}));
const text = "J'aimerais que tu continues l'histoire avec 2 nouvelles pages, avec des rebonissements, des plans dynamiques et des effets.";
const args = { ...sendArgs, context: JSON.stringify(context), narrative, text };
const page = i => ({ tool: "createPage", pageId: "p" + i, name: "Page " + i, width: 1000, height: 1400 });
const answer = { message: "Deux pistes.", commands: [] };
const tool = (call, name) => JSON.parse(routerText(call.messages.find(m => m.tool_call_id === "call_" + name)));
const input = call => JSON.parse(routerText(call.messages[1]).split("\n")[0]);

test("une modification locale reste limitée à la page active et peut se faire en un seul appel", async () => {
  const { alice, state, queued } = await setup();
  const update = pageId => ({ tool: "updatePage", pageId, patch: { background: "#abcdef" } });
  const local = { message: "Papier bleu", commands: [update("p1")] };
  const calls = respond(local);
  await alice.mutation(agent.turns.send, { ...args, text: "Passe le fond de cette page en bleu clair." });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(calls).toHaveLength(1);
  expect(turn.status).toBe("ready");
  expect(turn.operations?.some(op => op.toolCall)).toBeFalsy();
  expect(JSON.parse(turn.plan).commands).toEqual(local.commands);
  expect(() => validatePlan({ ...local, commands: [update("p6")] }, context)).toThrow("page active");
});

test("Apex · page 1 ouverte, l’agent consulte la fin p. 6 avant de proposer les pages 7 et 8", async () => {
  const { alice, state, queued, t } = await setup();
  expect((await state()).supportsChapterMemory).toBe(true);
  const preview = await t.run(async ctx => ctx.db.insert("agentFiles", {
    draftKey, ownerId: "alice", storage: await seedFile(ctx, new Blob(["fin"], { type: "image/jpeg" })),
  }));
  const story = narrative.map((p, i) => i === 5 ? { ...p, illustrated: true, preview } : p);
  const creativeNote = "Je repars du silence de la page 6 avec un plan large.";
  const requests = respond(
    toolCalls(["readChapter", { mode: "continue", page: 0 }], ["readPage", { page: 5 }]),
    { creativeNote, message: "Une alerte", commands: [page(7)], nextStep: "continue" },
    { message: "La fuite", commands: [page(8)] },
  );
  await alice.mutation(agent.turns.send, { ...args, narrative: story });
  await queued.shift()();
  const live = (await state()).turns[0];
  const project = input(requests[0]);
  expect(project.readProject.active).toBe("p1");
  expect(project.narrativeMemory).toMatchObject({
    activePage: 1, lastStoryPage: 6, pageCount: 6, previewPages: [6], chapterNumber: 1,
  });
  expect(project.narrativeMemory.pages[5].excerpt).toBe(narrative[5].excerpt);
  expect(requests[0].tools.map(t => t.function.name)).toContain("getPagePreview");
  expect(live).toMatchObject({
    status: "planning", calls: 1,
    trace: { chapter: { activePage: 1, lastStoryPage: 6 }, memoryPages: 6,
      locations: [{ pageId: "p6", layerIds: [] }, { pageId: "p5", layerIds: [] }] },
    operations: [
      { tool: "readChapter", toolCall: true, status: "done", continueFrom: 6, target: "Chapitre 1", detail: "Détail p. 5 et 6" },
      { tool: "readPage", toolCall: true, status: "done", target: "Page 5" },
    ],
  });
  expect(JSON.stringify(live.operations)).not.toMatch(/Dialogue|signal|fingerprint|p6|throughPage/);
  while (queued.length && requests.length < 2) await queued.shift()();
  expect((await state()).turns[0].error).toBeUndefined();
  expect(tool(requests[1], "readChapter").ending[1]).toMatchObject({
    page: 6, excerpt: narrative[5].excerpt, getPagePreview: 1,
  });
  expect(tool(requests[1], "readPage").excerpt).toBe(narrative[4].excerpt);
  expect(JSON.stringify(tool(requests[1], "readChapter"))).not.toContain(preview);
  expect((await state()).turns[0].operations.at(-1).creativeNote).toBe(creativeNote);
  while (queued.length) await queued.shift()();
  expect(input(requests[2]).narrativeMemory.continueFrom).toBe(6);
  const result = (await state()).turns[0];
  expect(result).toMatchObject({ status: "ready", calls: 3 });
  expect(JSON.parse(result.plan).commands).toEqual([page(7), page(8)]);
  expect(queued).toHaveLength(0);
});

test("une bifurcation explicite se limite à la page choisie, y compris pour le raccord visuel par défaut", async () => {
  const { alice, state, queued } = await setup();
  const calls = respond(toolCalls(["readChapter", { mode: "fromPage", page: 3 }]), answer);
  await alice.mutation(agent.turns.send, { ...args, text: "Et si on bifurquait à la troisième planche ?" });
  while (queued.length) await queued.shift()();
  const result = tool(calls[1], "readChapter");
  expect(result.continueFrom).toBe(3);
  expect(result.pages.map(p => p.page)).toEqual([1, 2, 3]);
  expect(result.ending.map(p => p.page)).toEqual([2, 3]);
  expect(input(calls[1]).narrativeMemory.continueFrom).toBe(3);
  const { operations } = (await state()).turns[0];
  const refs = referenceInputs({ ...sendArgs, text: "Autre chemin", operations, outputs: [], cards: [],
    narrative: [1, 3, 6].map(page => ({ page, preview: "file" + page })) }, [{ edit: false }]);
  expect(refs.map(r => r.fileId)).toEqual(["file3"]);
});

test("les outils retrouvent les mentions et les extraits partagés sans les recopier dans le journal", async () => {
  const { alice, state, queued } = await setup();
  const card = { kind: "character", name: "Susanne", description: "Casquette vermillon" };
  await alice.mutation(agent.studio.saveCard, { draftKey, ...card });
  const calls = respond(toolCalls(["readStoryPlan", { section: "chapter" }], ["readCharacters", { name: "susanne" }]), answer);
  const storyPlan = { chapter: "La révélation secrète" };
  await alice.mutation(agent.turns.send, { ...args, context: JSON.stringify({ ...context, storyPlan }) });
  while (queued.length) await queued.shift()();
  expect(tool(calls[1], "readCharacters").characters[0]).toMatchObject({
    name: card.name, description: card.description, mentions: [6],
  });
  expect(tool(calls[1], "readStoryPlan").text).toBe(storyPlan.chapter);
  const { operations } = (await state()).turns[0];
  expect(operations).toMatchObject([
    { tool: "readStoryPlan", target: "Chapitre" }, { tool: "readCharacters", target: "Susanne", cardIndex: 0 },
  ]);
  expect(JSON.stringify(operations)).not.toMatch(/Casquette|révélation|signal/);
});

test("mémoire, scénario et fiches désactivés ne sont pas accessibles par les outils", async () => {
  const { alice, state, queued } = await setup();
  const { settings } = await state();
  await alice.mutation(agent.studio.configure, { draftKey, settings: { ...settings, includeMemory: false, includeStoryPlan: false } });
  await alice.mutation(agent.studio.saveCard, { draftKey, kind: "character", name: "Susanne", description: "Casquette" });
  await alice.mutation(agent.studio.setCardEnabled, { draftKey, id: (await state()).cards[0]._id, enabled: false });
  const calls = respond(answer);
  await alice.mutation(agent.turns.send, { ...args, context: JSON.stringify({ ...context, storyPlan: { chapter: "Secret" } }) });
  await queued.shift()();
  expect(input(calls[0]).narrativeMemory).toBeUndefined();
  expect(JSON.stringify(input(calls[0]))).not.toMatch(/Susanne|Casquette|Secret|Dialogue|memoryScope/);
  expect(calls[0].tools.map(t => t.function.name).join()).not.toMatch(/readChapter|readPage|readStoryPlan|readCharacters|getPagePreview/);
  expect((await state()).turns[0].trace.chapter).toBeUndefined();
});

test("une reprise après sauvegarde conserve le point de départ sans relancer les lectures", async () => {
  const { alice, state, queued } = await setup();
  const calls = respond(toolCalls(["readChapter", { mode: "continue", page: 0 }]),
    { message: "Course", commands: [page(7)], nextStep: "continue" },
    { message: "Arrivée", commands: [page(8)] });
  const id = await alice.mutation(agent.turns.send, args);
  while (queued.length && calls.length < 2) await queued.shift()();
  await alice.mutation(agent.steps.pause, { id });
  expect((await state()).turns[0]).toMatchObject({ pauseRequested: true, savedStages: 1 });
  await alice.mutation(agent.turns.resume, { id });
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(3);
  expect(calls[2].tools).toBeUndefined();
  expect(input(calls[2]).narrativeMemory.continueFrom).toBe(6);
  const [done] = (await state()).turns;
  expect(done.operations.filter(op => op.tool === "readChapter")).toMatchObject([{ continueFrom: 6 }]);
  expect(done.status).toBe("ready");
});

test("ni une page vide ni une lecture indisponible ne créent de faux raccord", async () => {
  const { alice, state, queued } = await setup();
  const calls = respond(toolCalls(["readChapter", { mode: "fromPage", page: 6 }], ["readPage", { page: 2 }]), answer);
  await alice.mutation(agent.turns.send, { ...args, narrative: [narrative[0], narrative[4]] });
  while (queued.length) await queued.shift()();
  expect(input(calls[0]).narrativeMemory.lastStoryPage).toBe(5);
  expect(tool(calls[1], "readChapter").error).toBeTruthy();
  const [turn] = (await state()).turns;
  expect(turn.operations.map(op => op.status)).toEqual(["review", "review"]);
  expect(turn.operations.some(op => op.continueFrom || op.focus)).toBe(false);
  expect(input(calls[1]).narrativeMemory.continueFrom).toBeUndefined();
});

test("100 pages, extraits bornés et relecture ciblée d’une ancienne page", async () => {
  const { alice, state, queued } = await setup();
  const list = Array.from({ length: 100 }, (_, i) => ({ ...pages[0], id: "p" + (i + 1), name: "Scène " + (i + 1) }));
  const story = list.map(({ id }, index) => ({ ...narrative[0], pageId: id, excerpt: "x".repeat(130) + index }));
  const calls = respond(toolCalls(["readChapter", { mode: "overview", page: 0 }], ["readPage", { page: 19 }]), answer);
  await alice.mutation(agent.turns.send, { ...args, narrative: story, context: JSON.stringify({ ...context, pages: list }) });
  while (queued.length) await queued.shift()();
  const overview = tool(calls[1], "readChapter");
  expect(overview.pages).toHaveLength(100);
  expect(overview.pages.reduce((n, p) => n + p.text.length, 0)).toBeLessThanOrEqual(10_000);
  expect(input(calls[0]).narrativeMemory.pages[18].excerpt).toBeUndefined();
  expect(tool(calls[1], "readPage").excerpt).toBe(story[18].excerpt);
  expect((await state()).turns[0].operations[0].continueFrom).toBeUndefined();
});
