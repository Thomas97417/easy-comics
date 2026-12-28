import { expect, spyOn, test } from "bun:test";
import { agent, draftKey, respond, routerChunk, routerStream, routerText, sendArgs, setup, toolCalls } from "./fixtures";
import { setupSubscriptions, subscriber } from "./subscription-fixtures";
import { applyBoard } from "./story-edits";
import { toolDetail } from "./activity-details";

setupSubscriptions();

const board = {
  threads: [{ id: "main", name: "Intrigue", color: "coral" }], summary: "",
  beats: [{ id: "a", type: "Scène", thread: "main", title: "Piste de l’agent", character: "Susanne", body: "", x: 0, y: 0 }],
  links: [],
};
const storyPlan = { chapter: "La piste.", pages: "La poursuite." };
const pages = Array.from({ length: 8 }, (_, i) =>
  ({ id: "p" + (i + 1), name: "Page " + (i + 1), width: 1000, height: 1400 }));
const args = {
  ...sendArgs, text: "Analyse mon chapitre, crée trois cartes reliées et mets à jour la fiche de Susanne.",
  context: JSON.stringify({ ...JSON.parse(sendArgs.context), storyPlan, pages }),
  workspace: { chapter: JSON.stringify(board), chapterNumber: 1 },
};
const chapter = {
  scope: "chapter",
  nodes: ["Signal", "Piège", "Révélation"].map((title, i) => ({ id: "new:" + i, title })),
  links: ["a", "new:0", "new:1"].map((from, i) => ({ from, to: "new:" + i, relation: "Prépare" })),
};
const proposal = edit => ["proposeStoryChanges", edit];
const invalid = proposal({ ...chapter, links: [{ from: "id-privé", to: "new:0", relation: "Puis" }] });
const card = { kind: "character", name: "Susanne", description: "Inspectrice" };
const update = ["proposeReferences", { cards: [{ ...card, number: 1, description: "Détective" }] }];
const answer = { message: "Vérifie les propositions.", commands: [] };
const broken = '{"message":"texte-illisible","commands":[{"tool":"createPage","pageId":"p9"}]';
const tools = call => call.tools.map(t => t.function.name);
const schema = (call, name) => call.tools.find(t => t.function.name === name).function.parameters;

async function run(...replies) {
  const { alice, state, queued } = await setup();
  await alice.mutation(agent.studio.saveCard, { draftKey, ...card });
  const calls = respond(...replies);
  await alice.mutation(agent.turns.send, args);
  while (queued.length) await queued.shift()();
  const { turns: [turn], cards } = await state();
  expect(cards[0].description).toBe(card.description);
  return { calls, turn };
}

test("Apex · après sept lectures, un lot refusé et une réponse illisible, l’agent peut corriger et préparer la fiche", async () => {
  const { calls, turn } = await run(
    toolCalls(["readStoryPlan", { section: "chapter" }], ["readStoryGraph", { scope: "chapter", offset: 0 }],
      ["readReferences", { kind: "character" }], ["readCharacters", { name: card.name }]),
    toolCalls(["readStoryNodes", { scope: "chapter", ids: ["a"] }], ["readStoryPlan", { section: "pages" }]),
    toolCalls(["readStoryPlan", { section: "series" }], invalid),
    broken,
    toolCalls(proposal(chapter), update), answer,
  );
  expect(schema(calls[0], "readStoryPlan").properties.section.enum).toEqual(["chapter", "pages"]);
  for (const name of ["readStoryGraph", "readStoryNodes", "proposeStoryChanges"])
    expect(schema(calls[0], name).properties.scope.enum).toEqual(["chapter"]);
  expect(schema(calls[0], "proposeStoryChanges").required).toEqual(["scope"]);
  expect(calls[3].tool_choice).not.toBe("none");
  expect(calls).toHaveLength(6);
  expect(routerText(calls[4].messages[0])).toContain("Corrige le lot refusé");
  expect(JSON.stringify(calls[4].messages)).not.toContain("texte-illisible");
  expect(calls[4].tool_choice).not.toBe("none");
  expect(turn).toMatchObject({ status: "answered", calls: 6, tokens: 900 });
  expect(turn.spent).toBeCloseTo(.21);
  expect(turn.operations.slice(6)).toMatchObject([
    { target: "Série", status: "review", detail: "Extrait non partagé" },
    { target: "Chapitre", status: "corrected", detail: expect.stringContaining("carte de départ") },
    { tool: "repairPlan", repair: "model", status: "done" },
    { tool: "proposeStoryChanges", status: "done", detail: "3 cartes · 3 liens" },
    { tool: "proposeReferences", status: "done" },
  ]);
  expect(JSON.stringify(turn)).not.toMatch(/texte-illisible|id-privé/);
  const proposals = turn.storyProposals.map(p => p.proposal);
  expect(proposals).toHaveLength(2);
  expect(proposals.find(p => p.scope === "references").cards[0].description).toBe("Détective");
  const plan = await applyBoard(board, proposals.find(p => p.scope === "chapter"), { pages });
  expect(plan.beats).toHaveLength(4);
  expect(plan.links).toHaveLength(3);
  expect(plan.links[0].from).toBe("a");
});

test("l’agent peut consulter les fiches après huit lectures puis résoudre plusieurs refus successifs", async () => {
  const { turn, calls } = await run(
    ...pages.map(page => toolCalls(["inspectPage", { pageId: page.id, offset: 0 }])),
    toolCalls(["readReferences", { kind: "character" }], ["readStoryGraph", { scope: "chapter", offset: 0 }]),
    toolCalls(invalid, ["proposeReferences", { cards: [{ ...card, number: 7 }] }]),
    toolCalls(proposal({ ...chapter, nodes: [{ id: "new:a" }] }),
      ["proposeReferences", { cards: [{ ...card, number: 0 }] }]),
    toolCalls(proposal({ ...chapter, nodes: [{ ...chapter.nodes[0], thread: "absent" }] })),
    toolCalls(proposal({ ...chapter, nodes: [{ ...chapter.nodes[0], pageId: "absente" }] })),
    toolCalls(proposal(chapter), update), answer,
  );
  expect(tools(calls[8])).toContain("readReferences");
  expect(tools(calls[13])).toContain("proposeStoryChanges");
  expect(tools(calls[13])).toContain("proposeReferences");
  expect(calls.every(call => call.tool_choice !== "none")).toBe(true);
  expect(turn.status).toBe("answered");
  expect(turn.operations.filter(op => op.tool === "proposeStoryChanges").map(op => op.status))
    .toEqual(["corrected", "corrected", "corrected", "corrected", "done"]);
  expect(turn.operations.filter(op => op.tool === "proposeReferences").map(op => op.status))
    .toEqual(["corrected", "corrected", "done"]);
  expect(turn.storyProposals).toHaveLength(2);
});

test("varier les identifiants sans résoudre le même refus ne prolonge pas la demande", async () => {
  const attempts = [1, 2, 3, 4].map(n => toolCalls(proposal({ ...chapter,
    links: [{ ...chapter.links[0], from: "inconnue-" + n }] })));
  const { turn, calls } = await run(...attempts, { message: "Lien à préciser", commands: [] });
  expect(calls[4].tool_choice).toBe("none");
  expect(turn.status).toBe("answered");
  expect(turn.storyProposals).toBeUndefined();
  expect(JSON.stringify(turn)).not.toContain("inconnue-");
});

test("le quota reste vérifié avant le dixième appel, même après neuf lectures utiles", async () => {
  process.env.TRAME_MONTHLY_USD = "0.45";
  const { alice, usage, queued, state } = await subscriber();
  const calls = respond(...pages.map(page => toolCalls(["inspectPage", { pageId: page.id, offset: 0 }])),
    toolCalls(["readStoryGraph", { scope: "chapter", offset: 0 }]), toolCalls(proposal(chapter)), answer);
  await alice.mutation(agent.turns.send, args);
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(9);
  expect((await usage()).remaining).toBe(0);
  const [turn] = (await state()).turns;
  expect(turn).toMatchObject({ status: "failed", error: expect.stringContaining("Quota Trame"), calls: 9 });
  expect(turn.operations).toHaveLength(9);
  expect(turn.storyProposals).toBeUndefined();
});

test("une relation hors schéma est signalée sans exposer les paramètres du modèle", async () => {
  const { turn } = await run(toolCalls(proposal({ ...chapter,
    links: [{ ...chapter.links[0], relation: "secret-artiste" }] })), toolCalls(proposal(chapter)), answer);
  expect(turn.operations[0]).toMatchObject({ status: "corrected", detail: "Type de lien manquant ou inconnu" });
  expect(JSON.stringify(turn)).not.toContain("secret-artiste");
  expect(toolDetail("proposeReferences", { error: "secret-artiste" }, true)).toBe("Proposition invalide");
});

test("une réponse finale illisible conserve seulement les propositions validées et ne relance aucun appel", async () => {
  const { turn, calls } = await run(toolCalls(proposal(chapter), update), broken);
  expect(calls).toHaveLength(2);
  expect(turn.status).toBe("answered");
  expect(turn.storyProposals).toHaveLength(2);
  expect(JSON.parse(turn.plan)).toEqual({ commands: [], message: expect.stringContaining("illisible") });
  expect(JSON.stringify(turn)).not.toContain("texte-illisible");
});

test("la reprise laisse la fiche validée intacte et n’expose que l’outil encore nécessaire", async () => {
  const { turn, calls } = await run(toolCalls(invalid, update), broken, toolCalls(proposal(chapter)), answer);
  expect(tools(calls[2])).toEqual(["proposeStoryChanges"]);
  expect(calls[3].tool_choice).toBe("none");
  expect(turn.status).toBe("answered");
  expect(turn.storyProposals).toHaveLength(2);
  expect(turn.operations.filter(op => op.tool === "proposeReferences")).toHaveLength(1);
});

test("le quota Trame est contrôlé avant de reprendre une proposition refusée", async () => {
  process.env.TRAME_MONTHLY_USD = "0.03";
  const { alice, usage, queued, state } = await subscriber();
  const calls = respond(toolCalls(invalid), broken, toolCalls(proposal(chapter)));
  await alice.mutation(agent.turns.send, args);
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(2);
  expect((await usage()).remaining).toBe(0);
  expect((await state()).turns[0]).toMatchObject({
    status: "failed", error: expect.stringContaining("Quota Trame"), calls: 2, spent: 0,
  });
});

test("après une lecture, une réponse illisible ne contourne pas le quota de la correction", async () => {
  process.env.TRAME_MONTHLY_USD = "0.03";
  const { alice, queued, state } = await subscriber();
  const calls = respond(toolCalls(["readStoryGraph", { scope: "chapter", offset: 0 }]), broken, answer);
  await alice.mutation(agent.turns.send, args);
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(2);
  const [turn] = (await state()).turns;
  expect(turn.error).toContain("Quota Trame");
  expect(turn.storyProposals).toBeUndefined();
  expect(turn.operations.at(-1)).toMatchObject({ tool: "repairPlan", status: "interrupted" });
});

test("une seule reprise est possible, sans reconstituer une commande ni un lot refusé", async () => {
  const { turn, calls } = await run(toolCalls(invalid), broken, broken);
  expect(calls).toHaveLength(3);
  expect(turn.status).toBe("failed");
  expect(turn.plan).toBeUndefined();
  expect(turn.storyProposals).toBeUndefined();
  expect(turn.error).toContain("Lien invalide");
  expect(JSON.stringify(turn)).not.toMatch(/texte-illisible|id-privé/);
});

test("Trame prépare le chapitre 2 sans appel de correction pour un fil principal répété et des alias locaux", async () => {
  const { alice, state, queued } = await subscriber();
  const calls = respond(toolCalls(["readStoryGraph", { scope: "chapter", offset: 0 }]),
    toolCalls(proposal({ scope: "chapter", targetChapter: 2, threads: board.threads, nodes: [
      { id: "entrée", thread: "main", title: "L’entrée", pageId: "" },
      { id: "casier", title: "Le casier 17" },
    ] })), answer);
  await alice.mutation(agent.turns.send, { ...sendArgs, text: "Prépare moi la trame pour le chapitre 2",
    workspace: { chapter: JSON.stringify(board) } });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(calls).toHaveLength(3);
  expect(turn).toMatchObject({ status: "answered", settings: { chatModel: "trame/flash-lite" } });
  expect(turn.operations.map(op => op.tool)).toEqual(["readStoryGraph", "proposeStoryChanges"]);
  const [chapter] = turn.storyProposals;
  expect(chapter.outcome).toBeUndefined();
  expect(chapter.proposal.destination).toMatchObject({ number: 2, source: 1 });
  expect(chapter.proposal.rows.map(row => row.kind)).toEqual(["chapter", "node", "node", "link"]);
  expect(chapter.proposal.rows.at(-1).after).toBe("L’entrée → Puis → Le casier 17");
});

test("après les lectures, la reprise réutilise les résultats et ne rejoue pas le JSON invalide", async () => {
  const { turn, calls } = await run(
    toolCalls(["readStoryGraph", { scope: "chapter", offset: 0 }]),
    toolCalls(["readStoryNodes", { scope: "chapter", ids: ["a"] }]),
    broken, toolCalls(proposal(chapter)), answer,
  );
  expect(calls).toHaveLength(5);
  expect(tools(calls[3])).toEqual(["proposeStoryChanges", "proposeReferences"]);
  expect(calls[3].messages.filter(m => m.role === "tool")).toHaveLength(2);
  expect(JSON.stringify(calls[3].messages)).toContain("Piste de l’agent");
  expect(JSON.stringify(calls[3].messages)).not.toContain("texte-illisible");
  expect(turn.operations.map(op => op.tool)).toEqual(["readStoryGraph", "readStoryNodes", "repairPlan", "proposeStoryChanges"]);
  expect(turn.status).toBe("answered");
  expect(turn.storyProposals[0].outcome).toBeUndefined();
  expect(JSON.parse(turn.plan).commands).toEqual([]);
});

test("deux réponses illisibles après une lecture interrompent la préparation sans rien appliquer", async () => {
  const { turn, calls } = await run(toolCalls(["readReferences", { kind: "all" }]), broken, broken);
  expect(calls).toHaveLength(3);
  expect(turn.status).toBe("failed");
  expect(turn.error).toContain("JSON illisible");
  expect(turn.operations.at(-1)).toMatchObject({ tool: "repairPlan", repair: "model", status: "review" });
  expect(turn.storyProposals).toBeUndefined();
});

test.each([{ message: "incomplet" }, "null"])("le premier appel peut aussi corriger une réponse incomplète (%j)", async incomplete => {
  const { turn, calls } = await run(incomplete, answer);
  expect(calls).toHaveLength(2);
  expect(turn.status).toBe("answered");
  expect(JSON.parse(turn.plan)).toEqual(answer);
});

test.each(["length", "content_filter"])("un arrêt du fournisseur (%s) ne relance ni ne publie de proposition", async reason => {
  const { alice, queued, state } = await setup();
  const calls = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(routerStream(toolCalls(invalid, ["proposeReferences", {
      cards: [{ ...card, number: 0 }],
    }])))
    .mockResolvedValueOnce(new Response(routerChunk({ content: broken }, reason) + "data: [DONE]\n\n",
      { headers: { "content-type": "text/event-stream" } }));
  await alice.mutation(agent.turns.send, args);
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(calls).toHaveBeenCalledTimes(2);
  expect(turn.status).toBe("failed");
  expect(turn.operations.map(op => op.status).sort()).toEqual(["done", "review"]);
  expect(turn.storyProposals).toBeUndefined();
  expect(turn.plan).toBeUndefined();
});
