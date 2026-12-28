import { seedFile } from "../testing/objects";
import { afterEach, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { applyBoard } from "./story-edits";
import { agent, draftKey, respond, restoreMocks, routerText, sendArgs, setup, toolCalls } from "./fixtures";

afterEach(restoreMocks);
const body = { type: "doc", content: [{ type: "paragraph", content: [
  { type: "text", text: "Le secret du phare", marks: [{ type: "bold" }] },
] }] };
const board = {
  threads: [{ id: "main", name: "Quête", color: "coral" }], summary: "Le retour.",
  beats: [{ id: "a", type: "Scène", thread: "main", title: "L’arrivée", character: "Lou", body, x: 23, y: 121 }],
  links: [],
};
const workspace = { chapter: JSON.stringify(board), series: JSON.stringify(board), chapterNumber: 1 };
const read = ["readStoryGraph", { scope: "chapter", offset: 0 }];
const edit = {
  scope: "chapter", threads: [{ id: "new:fil", name: "Le passé", color: "mint" }],
  nodes: [{ id: "a", title: "Le port", body: "Le secret du phare" },
    { id: "new:b", thread: "new:fil", type: "Indice", title: "Un signal", body: "La balise.", pageId: "p1", seriesBeatId: "a" }],
  links: [{ from: "a", to: "new:b", relation: "Prépare" }],
};
const answer = { message: "Vérifie la proposition.", commands: [], creativeNote: "Je prépare le retour avec un indice." };
const refs = { pages: JSON.parse(sendArgs.context).pages, series: board, chapterNumber: 1 };
const tool = (call, name) => JSON.parse(routerText(call.messages.find(m => m.tool_call_id === "call_" + name)));
const decide = (user, id, scope, apply = true) => user.mutation(agent.storyReview.decide, { id, draftKey, scope, apply });

test("les vrais appels de lecture et préparation produisent un lot vérifié, traçable et rejouable une seule fois", async () => {
  const { alice, bob, state, queued, t } = await setup();
  const calls = respond(toolCalls(read, ["readStoryNodes", { scope: "chapter", ids: ["a"] }]),
    toolCalls(["proposeStoryChanges", edit]), answer);
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, workspace });
  await queued.shift()();
  expect((await state()).turns[0].operations[1]).toMatchObject({
    tool: "readStoryNodes", target: "Chapitre · L’arrivée", board: { scope: "chapter", node: "a" },
  });
  await queued.shift()();
  while (queued.length && calls.length < 2) await queued.shift()();
  const preparing = (await state()).turns[0];
  expect(preparing.storyProposals).toBeUndefined();
  expect(preparing.planningUsage.writing).toMatchObject([{ scope: "chapter", prepared: true, items: [
    { label: "Fil", title: "Le passé" }, { title: "Le port", text: "" }, { title: "Un signal", text: "La balise." },
  ] }]);
  expect(preparing.operations[2]).toMatchObject({ status: "done", detail: "1 fil · 2 cartes · 1 lien" });
  expect(JSON.stringify(preparing)).not.toContain("Le secret du phare");
  await expect(decide(alice, id, "chapter")).rejects.toThrow("introuvable");
  while (queued.length) await queued.shift()();
  expect(JSON.stringify(calls[0].tools)).not.toMatch(/anyOf|oneOf|exclusiveMinimum/);
  expect(JSON.stringify(calls[0].messages)).not.toContain("Le secret du phare");
  expect(tool(calls[1], "readStoryNodes").nodes[0].body).toBe("Le secret du phare");
  expect(tool(calls[2], "proposeStoryChanges").pendingApproval).toBe(true);
  const [turn] = (await state()).turns;
  expect(turn.status).toBe("answered");
  expect(turn.planningUsage.writing).toBeUndefined();
  expect(turn.planningUsage.liveNote).toBeUndefined();
  expect(turn.operations.at(-1)).toMatchObject({ tool: "planStory", creativeNote: answer.creativeNote });
  const [{ proposal }] = turn.storyProposals;
  expect(proposal.rows.at(-1).after).toBe("Le port → Prépare → Un signal");
  const next = await applyBoard(board, proposal, refs);
  expect(next.beats[0]).toMatchObject({ title: "Le port", body, x: 23, y: 121 });
  expect(next.beats[1]).toMatchObject({ pageId: "p1", thread: next.threads[1].id, seriesBeatId: "a" });
  expect(next.links[0].to).toBe(next.beats[1].id);
  expect(await applyBoard(next, proposal, refs)).toBe(next);
  await expect(applyBoard({ ...board, summary: "Autre scénario" }, proposal, refs)).rejects.toThrow("changé");
  await expect(applyBoard(board, proposal, { ...refs, pages: [] })).rejects.toThrow("Page introuvable");
  await expect(decide(bob, id, "chapter")).rejects.toThrow("introuvable");
  await decide(alice, id, "chapter");
  await expect(decide(alice, id, "chapter", false)).rejects.toThrow("déjà");
  expect((await state()).turns[0].storyProposals[0].outcome).toBe("applied");
  expect(await t.run(ctx => ctx.db.query("agentStoryBoards").collect())).toEqual([]);
});

test("l’agent peut écrire la trame d’une série vide et préparer une planche dans la même réponse", async () => {
  const { alice, state, queued } = await setup();
  const series = JSON.stringify({ ...board, beats: [] });
  const proposal = { scope: "series", threads: [], nodes: [{ id: "new:a", title: "Le retour", chapter: 2 }],
    links: [], summary: "Une promesse." };
  respond(toolCalls(["proposeStoryChanges", proposal]), { message: "Deux propositions.",
    commands: [{ tool: "updatePage", pageId: "p1", patch: { background: "#abcdef" } }] });
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, workspace: { series } });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn.status).toBe("ready");
  const next = await applyBoard(JSON.parse(series), turn.storyProposals[0].proposal, refs);
  expect(next.beats[0]).toMatchObject({ title: "Le retour", chapter: 2 });
  await decide(alice, id, "series", false);
  await alice.mutation(agent.turns.finish, { id, applied: true });
  expect((await state()).turns[0]).toMatchObject({ status: "applied", storyProposals: [{ outcome: "dismissed" }] });
});

test("fiches de série, les choix enregistrés préservent les images et le guide commun", async () => {
  const { alice, bob, queued, t, state } = await setup();
  const seriesId = (await alice.mutation(api.comicSeries.create, { title: "Mer", description: "", notes: "Marée." }))._id;
  const image = await t.run(async ctx => ctx.db.insert("agentFiles", { ownerId: "alice", draftKey, storage: await seedFile(ctx, new Blob(["portrait"], { type: "image/jpeg" })) }));
  await alice.mutation(agent.studio.saveCard, { draftKey, seriesId, kind: "character", name: "Lou", description: "Marin", image });
  const cards = [
    { number: 1, kind: "character", name: "Lou", description: "Capitaine" },
    { number: 0, kind: "style", name: "Gravure", description: "Encre" },
    { number: 2, kind: "story", name: "Histoire et univers", description: "Un archipel." },
  ];
  const calls = respond(toolCalls(["readReferences", { kind: "all" }]), toolCalls(["proposeReferences", { cards }]), answer);
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, seriesId, workspace: {} });
  while (queued.length) await queued.shift()();
  expect(tool(calls[1], "readReferences").cards).toMatchObject([{ number: 1, name: "Lou" }, { number: 2, description: "Marée." }]);
  const list = async () => (await alice.query(agent.studio.get, { draftKey, seriesId })).cards;
  expect(await list()).toHaveLength(2);
  expect((await state()).turns[0].storyProposals[0].proposal.rows).toHaveLength(3);
  await expect(decide(bob, id, "references")).rejects.toThrow("introuvable");
  await decide(alice, id, "references");
  await decide(alice, id, "references");
  expect(await list()).toMatchObject([{ description: "Un archipel." }, { description: "Capitaine", image }, { kind: "style" }]);
  expect((await alice.query(api.comicSeries.getMine, { seriesId })).notes).toBe("Un archipel.");
  expect((await alice.query(agent.studio.traceCard, { id, index: 0 })).description).toBe("Marin");
});

test("désactiver Trame ou une fiche interdit leur lecture, y compris si le client joint les cartes", async () => {
  const { alice, state, queued, t } = await setup();
  await alice.mutation(agent.studio.saveCard, { draftKey, kind: "style", name: "Secret", description: "Ancien" });
  const { settings, cards } = await state();
  await alice.mutation(agent.studio.configure, { draftKey, settings: { ...settings, includeStoryPlan: false } });
  await alice.mutation(agent.studio.setCardEnabled, { draftKey, id: cards[0]._id, enabled: false });
  const calls = respond(toolCalls(["readReferences", { kind: "all" }]), answer);
  await alice.mutation(agent.turns.send, { ...sendArgs, workspace });
  expect(await t.run(ctx => ctx.db.query("agentStoryBoards").collect())).toEqual([]);
  while (queued.length) await queued.shift()();
  expect(calls[0].tools.map(t => t.function.name)).not.toContain("proposeStoryChanges");
  expect(tool(calls[1], "readReferences").cards).toEqual([]);
  expect(JSON.stringify(calls)).not.toContain("Ancien");
});

test("conflit de fiche, tout le lot reste intact", async () => {
  const { alice, state, queued } = await setup();
  const edit = { kind: "style", name: "Craie", description: "Blanc" };
  await alice.mutation(agent.studio.saveCard, { draftKey, ...edit });
  const { _id } = (await state()).cards[0];
  const cards = [{ number: 0, kind: "character", name: "Iris", description: "Guide" }, { ...edit, number: 1, description: "Noir" }];
  respond(toolCalls(["proposeReferences", { cards }]), answer);
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, workspace: {} });
  while (queued.length) await queued.shift()();
  await alice.mutation(agent.studio.saveCard, { draftKey, ...edit, id: _id, description: "Bleu" });
  await expect(decide(alice, id, "references")).rejects.toThrow("changé");
  expect((await state()).cards).toMatchObject([{ description: "Bleu" }]);
});

test("un lien vers une carte inconnue bloque tout le lot et sa correction est visible", async () => {
  const { alice, state, queued } = await setup();
  const invalid = { ...edit, links: [{ from: "a", to: "inventée", relation: "Puis" }] };
  const calls = respond(toolCalls(["proposeStoryChanges", invalid]), toolCalls(["proposeStoryChanges", edit]), answer);
  await alice.mutation(agent.turns.send, { ...sendArgs, workspace });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(tool(calls[1], "proposeStoryChanges").error).toContain("Lien invalide");
  expect(turn.operations.slice(0, 2).map(op => op.status)).toEqual(["corrected", "done"]);
  expect(turn.storyProposals).toHaveLength(1);
  expect(JSON.stringify(turn.storyProposals)).not.toContain("inventée");
});

test("l’agent retrouve une carte éloignée sans publier la recherche ni le texte de la carte", async () => {
  const { alice, state, queued } = await setup();
  const beats = Array.from({ length: 42 }, (_, i) => ({ ...board.beats[0], id: String(i), title: "Escale " + i,
    body: i === 36 ? "Les éclats du phare." : "Sur le quai" }));
  const calls = respond(toolCalls(["readStoryGraph", { scope: "series", offset: 0, query: "eclats" }]), answer);
  await alice.mutation(agent.turns.send, { ...sendArgs, workspace: { series: JSON.stringify({ ...board, beats }) } });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(tool(calls[1], "readStoryGraph").nodes).toMatchObject([{ id: "36" }]);
  expect(turn.operations[0]).toMatchObject({ target: "Série · Escale 36", board: { scope: "series", node: "36" } });
  expect(JSON.stringify(turn)).not.toMatch(/eclats|éclats/);
});

test("une tentative interrompue ne publie aucun brouillon abandonné lors de la reprise", async () => {
  const { alice, state, queued, t } = await setup();
  respond(toolCalls(["proposeStoryChanges", edit]), null, answer);
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, workspace });
  while (queued.length) await queued.shift()();
  const [failed] = (await state()).turns;
  expect(failed.status).toBe("failed");
  expect(failed.storyProposals).toBeUndefined();
  expect(await t.run(ctx => ctx.db.query("agentStoryBoards").collect())).toHaveLength(2);
  await alice.mutation(agent.turns.resume, { id });
  while (queued.length) await queued.shift()();
  const [finished] = (await state()).turns;
  expect(finished.status).toBe("answered");
  expect(finished.storyProposals).toBeUndefined();
  expect(await t.run(ctx => ctx.db.query("agentStoryBoards").collect())).toEqual([]);
});

test("une trame interrompue puis écartée libère les cartes du brouillon privé", async () => {
  const { alice, t, queued } = await setup();
  respond(toolCalls(["proposeStoryChanges", edit]));
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, workspace });
  await queued.shift()();
  await alice.mutation(agent.turns.finish, { id, applied: false });
  while (queued.length) await queued.shift()();
  expect(await t.run(ctx => ctx.db.query("agentStoryBoards").collect())).toEqual([]);
  expect((await t.run(ctx => ctx.db.get(id))).storyProposals).toBeUndefined();
});
