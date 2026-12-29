import { afterEach, expect, test } from "bun:test";
import { agent, draftKey, respond, restoreMocks, sendArgs, setup, toolCalls } from "./fixtures";
import { applyBoard, proposeBoard } from "./story-edits";

afterEach(restoreMocks);
const board = {
  threads: [{ id: "main", name: "Fil principal", color: "coral" }], summary: "", beats: [], links: [],
};
const nodes = ["Arrivée", "Le test", "Le registre"].map((title, i) => ({ id: "new:" + i, title }));
const chapter = { scope: "chapter", nodes };
const series = { scope: "series", nodes: nodes.slice(0, 2) };
const card = { kind: "character", number: 0, name: "Lina", description: "Élève" };
const refs = { pages: [] };
const scopes = ["references", "chapter", "series"];

async function prepare() {
  const { alice, bob, state, queued } = await setup();
  const workspace = { chapter: JSON.stringify(board), series: JSON.stringify(board) };
  respond(toolCalls(["proposeReferences", { cards: [card] }], ["proposeStoryChanges", chapter]),
    toolCalls(["proposeStoryChanges", { ...series, links: [] }]), { message: "Vérifie les trois propositions.", commands: [] });
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, workspace });
  while (queued.length) await queued.shift()();
  const decide = (scope, apply = true, user = alice) => user.mutation(agent.storyReview.decide, { id, draftKey, scope, apply });
  const groups = async () => (await state()).turns[0].storyProposals;
  return { alice, bob, decide, groups, state };
}

test("les nouvelles cartes sont reliées dès la proposition, avec les mêmes identifiants à l’application", async () => {
  const { bob, decide, groups, state } = await prepare();
  expect((await state()).cards).toEqual([]);
  const [turn] = (await state()).turns;
  expect(turn.operations.filter(op => op.tool === "proposeStoryChanges").map(op => op.detail))
    .toEqual(["3 cartes · 2 liens", "2 cartes · 1 lien"]);
  for (const { proposal } of await groups()) {
    if (proposal.scope === "references") continue;
    const plan = await applyBoard(board, proposal, refs);
    expect(plan.beats).toHaveLength(proposal.scope === "chapter" ? 3 : 2);
    expect(plan.links).toEqual(plan.beats.slice(1).map((beat, i) => ({
      from: plan.beats[i].id, to: beat.id, relation: "Puis",
    })));
    expect(proposal.rows.filter(row => row.kind === "link").map(row => row.after))
      .toEqual(["Arrivée → Puis → Le test", "Le test → Puis → Le registre"].slice(0, plan.links.length));
    expect(await applyBoard(plan, proposal, refs)).toBe(plan);
  }
  await expect(decide(scopes, true, bob)).rejects.toThrow("introuvable");
  await expect(decide(["chapter", "chapter"])).rejects.toThrow("introuvable");
  await decide(scopes);
  await decide(scopes);
  expect((await groups()).every(group => group.outcome === "applied")).toBe(true);
  expect((await state()).cards).toMatchObject([{ name: "Lina" }]);
});

test("une fiche en conflit bloque toutes les décisions et une fiche écartée reste écartée", async () => {
  const { alice, decide, groups, state } = await prepare();
  await alice.mutation(agent.studio.saveCard, { draftKey, kind: card.kind, name: card.name, description: "Autre version" });
  await expect(decide(scopes)).rejects.toThrow("existe déjà");
  expect((await groups()).every(group => !group.outcome)).toBe(true);
  await decide("references", false);
  await expect(decide(scopes)).rejects.toThrow("déjà été traitée");
  await decide(["series", "chapter"]);
  const results = Object.fromEntries((await groups()).map(group => [group.proposal.scope, group.outcome]));
  expect(results).toEqual({ references: "dismissed", chapter: "applied", series: "applied" });
  expect((await state()).cards).toMatchObject([{ description: "Autre version" }]);
});

test("la succession reste dans chaque fil, respecte les graphes explicites et les idées indépendantes", async () => {
  const edit = { ...chapter, links: [], threads: [{ id: "new:fil", name: "Autre", color: "iris" }],
    nodes: [nodes[0], { ...nodes[1], thread: "new:fil" }, nodes[2]] };
  const proposal = await proposeBoard(board, edit, refs);
  expect(proposal.edit.links).toEqual([{ from: "new:0", to: "new:2", relation: "Puis" }]);
  expect(edit.links).toEqual([]);
  const independent = await proposeBoard(board, { ...edit, independent: true }, refs);
  expect((await applyBoard(board, independent, refs)).links).toEqual([]);
  const links = [{ from: "new:2", to: "new:1", relation: "En parallèle" }];
  const branch = await proposeBoard(board, { ...edit, links }, refs);
  expect(branch.edit.links).toEqual(links);
});
