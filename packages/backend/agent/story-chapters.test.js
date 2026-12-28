import { afterEach, expect, test } from "bun:test";
import { agent, draftKey, respond, restoreMocks, routerText, sendArgs, setup, toolCalls } from "./fixtures";
import { applyBoard } from "./story-edits";
import { emptyPlan } from "../story-plan";

afterEach(restoreMocks);
const first = { ...emptyPlan, summary: "Le lycée.", beats: [
  { id: "scene1", title: "L’arrivée", character: "Lina", body: "Premier jour", x: 0, y: 0, thread: "main", type: "Scène" },
] };
const workspace = { chapter: JSON.stringify(first), series: JSON.stringify(emptyPlan),
  chapters: { published: 0, drafts: [1], complete: true } };
const send = { ...sendArgs, text: "Prépare moi la trame pour le chapitre 2", workspace };
const next = { scope: "chapter", targetChapter: 2, chapterTitle: "Le casier 17",
  nodes: [{ id: "new:a", title: "Un bruit" }, { id: "new:b", title: "Le casier" }] };
const changes = edit => toolCalls(["proposeStoryChanges", edit]);
const answer = { message: "Vérifie la proposition.", commands: [] };

test("les quatre lectures sont réutilisées pour proposer un autre chapitre après une réponse illisible", async () => {
  const { alice, bob, state, queued } = await setup();
  const graphs = toolCalls(["readStoryGraph", { scope: "series", offset: 0 }], ["readStoryGraph", { scope: "chapter", offset: 0 }]);
  const nodes = toolCalls(["readStoryNodes", { scope: "chapter", ids: ["scene1"] }], ["readStoryNodes", { scope: "series", ids: [] }]);
  for (const round of [graphs, nodes]) round.tool_calls[1].id += "_2";
  const calls = respond(
    graphs, nodes,
    '{"message":"brouillon tronqué', changes(next), "Je termine par la découverte du casier.",
  );
  const id = await alice.mutation(agent.turns.send, send);
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn.status).toBe("answered");
  expect(calls).toHaveLength(5);
  const retained = calls[3].messages.filter(m => m.role === "tool");
  expect(retained).toHaveLength(4);
  expect(JSON.parse(routerText(retained[0])).chapters).toEqual(workspace.chapters);
  expect(JSON.stringify(calls[3])).not.toContain("brouillon tronqué");
  expect(JSON.parse(turn.plan)).toEqual({ commands: [], message: "Je termine par la découverte du casier." });
  expect(turn.operations.slice(-2)).toMatchObject([
    { tool: "repairPlan" },
    { tool: "proposeStoryChanges", target: "Chapitre 2", detail: "Ouverture ou création proposée · 2 cartes · 1 lien" },
  ]);
  const [{ proposal, outcome }] = turn.storyProposals;
  expect(outcome).toBeUndefined();
  expect(proposal.destination).toMatchObject({ number: 2, action: "auto", source: 1, title: "Le casier 17" });
  expect(JSON.stringify(calls)).not.toContain(proposal.destination.draftKey);
  const board = await applyBoard(emptyPlan, proposal, { pages: [] });
  expect(board.beats.map(n => n.title)).toEqual(["Un bruit", "Le casier"]);
  expect(board.links).toHaveLength(1);
  await expect(applyBoard(first, proposal, { pages: [] })).rejects.toThrow("changé");
  const args = { id, draftKey, scope: "chapter", apply: true };
  await expect(alice.mutation(agent.storyReview.decide, args)).rejects.toThrow("chapitre cible");
  args.chapterTarget = { key: proposal.destination.draftKey, choice: proposal.destination.draftKey };
  await expect(bob.mutation(agent.storyReview.decide, args)).rejects.toThrow("introuvable");
  await alice.mutation(agent.storyReview.decide, args);
  expect((await state()).turns[0].storyProposals[0].outcome).toBe("applied");
  await expect(alice.mutation(agent.storyReview.decide, { ...args,
    chapterTarget: { ...args.chapterTarget, choice: "another" } })).rejects.toThrow("chapitre cible");
});

test("Réessayer sur un ancien projet accepte le fil principal, les pages vides et les identifiants locaux", async () => {
  const { alice, state, queued } = await setup();
  const series = { ...first, beats: [{ ...first.beats[0], id: "arc2", title: "Le casier 17", chapter: 2 }] };
  const calls = respond('{"message":', '{"message":',
    toolCalls(["readStoryGraph", { scope: "chapter", offset: 0 }]),
    toolCalls(["readStoryGraph", { scope: "series", offset: 0 }]),
    changes({ ...next, threads: [...emptyPlan.threads, { id: "secret", name: "Secret", color: "mint" }],
      nodes: [{ id: "bruit", thread: "main", title: "Un bruit", pageId: "", chapter: 2, seriesBeatId: "arc2" },
        { id: "new:porte", thread: "secret", title: "Une porte", pageId: "  " }],
      links: [{ from: "bruit", to: "new:porte", relation: "Prépare" }] }), answer);
  const id = await alice.mutation(agent.turns.send, { ...send, workspace: {
    chapter: workspace.chapter, series: JSON.stringify(series),
  } });
  while (queued.length) await queued.shift()();
  expect((await state()).turns[0].status).toBe("failed");
  await alice.mutation(agent.turns.resume, { id });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn.operations.map(op => op.status)).toEqual(["done", "done", "done"]);
  expect(calls).toHaveLength(6);
  const [{ proposal, outcome }] = turn.storyProposals;
  expect(outcome).toBeUndefined();
  expect(proposal.destination).toMatchObject({ number: 2, source: 1 });
  const board = await applyBoard(emptyPlan, proposal, { pages: [], chapterNumber: 2, series });
  expect(board.threads.map(t => t.name)).toEqual(["Fil principal", "Secret"]);
  expect(board.beats.map(n => n.thread)).toEqual(board.threads.map(t => t.id));
  expect(board.beats[0].seriesBeatId).toBe("arc2");
  expect(board.beats.every(n => !n.pageId && !n.chapter && n.id !== "bruit" && n.id !== "scene1")).toBe(true);
  expect(board.links).toEqual([{ from: board.beats[0].id, to: board.beats[1].id, relation: "Prépare" }]);
});

test("une vraie référence de page est refusée avec le champ à corriger, puis le lot est réparable", async () => {
  const { alice, state, queued } = await setup();
  const calls = respond(changes({ ...next, nodes: [next.nodes[0], { ...next.nodes[1], pageId: "page-privée" }] }),
    changes(next), answer);
  await alice.mutation(agent.turns.send, send);
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  const issue = JSON.parse(routerText(calls[1].messages.find(m => m.role === "tool")));
  expect(issue.field).toBe("nodes[1].pageId");
  expect(issue.error).toContain("page");
  expect(JSON.stringify(turn)).not.toContain("page-privée");
  expect(turn.operations.map(op => op.status)).toEqual(["corrected", "done"]);
  expect(turn.storyProposals[0].outcome).toBeUndefined();
});

test("l’ouverture seule reste soumise à validation et ne dessine jamais sur le chapitre source", async () => {
  const { alice, state, queued } = await setup();
  respond(changes({ scope: "chapter", targetChapter: 1, chapterAction: "open" }),
    { ...answer, commands: [{ tool: "updatePage", pageId: "p1", patch: { background: "#abcdef" } }] });
  const id = await alice.mutation(agent.turns.send, { ...send, workspace: { ...workspace, chapterNumber: 2 } });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(JSON.parse(turn.plan).commands).toEqual([]);
  const [{ proposal }] = turn.storyProposals;
  expect(proposal.rows).toHaveLength(1);
  expect(proposal.destination).toMatchObject({ action: "open", number: 1, source: 2 });
  await alice.mutation(agent.storyReview.decide, { id, draftKey, scope: "chapter", apply: false });
  expect((await state()).turns[0].storyProposals[0].outcome).toBe("dismissed");
});

test.each([
  { targetChapter: 1 }, { targetChapter: -1 }, { scope: "series" }, { projectId: "untrusted" },
  { nodes: [{ id: "scene1", title: "Ancienne carte" }] },
  { nodes: [{ id: "new:a", title: "Erreur", pageId: "p1" }] },
  { nodes: [{ id: "a", title: "Mauvais numéro", chapter: 1 }] },
  { links: [{ from: "scene1", to: "new:b", relation: "Puis" }] },
  { nodes: [{ id: "a", title: "Duplicata" }, { id: "a", title: "Doublon" }] },
])("une cible ou un lien hors du chapitre est refusé (%j)", async patch => {
  const { alice, state, queued } = await setup();
  respond(changes({ ...next, ...patch }), answer);
  await alice.mutation(agent.turns.send, send);
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn.operations[0].status).toBe("review");
  expect(turn.storyProposals).toBeUndefined();
});
