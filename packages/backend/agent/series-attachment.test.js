import { afterEach, expect, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { emptyPlan } from "../story-plan";
import { seedFile } from "../testing/objects";
import { agent, draftKey, respond, restoreMocks, routerText, sendArgs, setup, toolCalls } from "./fixtures";

afterEach(restoreMocks);
const title = "Le Lycée des Éveillés";
const plan = JSON.stringify({ ...emptyPlan, summary: "Intrigue locale" });
const story = { ...emptyPlan, summary: "Un secret dans le casier 17" };
const answer = { message: "Vérifie les séries.", commands: [] };

async function prepare({ choice = { title, existing: true }, duplicate = false, conflict = false, search = true } = {}) {
  const instance = await setup();
  const { t, alice, bob, state, queued } = instance;
  const create = (user, fields = {}) => user.mutation(api.comicSeries.create, { title, description: "", webtoon: true, ...fields });
  const other = await create(bob, { description: "SECRET AUTRE COMPTE" });
  await create(alice, { description: "SECRET AUTRE FORMAT", webtoon: undefined });
  const { _id: seriesId } = await create(alice);
  if (duplicate) await create(alice, { description: "Autre intrigue" });
  const old = crypto.randomUUID();
  await t.run(async ctx => {
    await ctx.db.patch(seriesId, { chapterCount: 2 });
    await ctx.db.insert("seriesPlots", { seriesId, ownerId: "alice", revision: 3, data: JSON.stringify(story),
      draftNumbers: [{ number: 3, draftKey: old }] });
  });
  const first = { number: 1, title: "L’admission", draftKey: crypto.randomUUID(), revision: 1 };
  first.projectId = await t.run(async ctx => ctx.db.insert("comicProjects", {
    ownerId: "alice", draftKey: first.draftKey, title: first.title, webtoon: true, pageCount: 2,
    original: await seedFile(ctx, new Blob(["planche"])), revision: 1, updatedAt: Date.now(),
  }));
  const members = [first, { number: 2, draftKey, title: "Le casier 17" }];
  const card = { kind: "character", name: "Inès", description: "Élève" };
  await alice.mutation(agent.studio.saveCard, { draftKey, ...card });
  if (conflict) await alice.mutation(agent.studio.saveCard, { draftKey: old, seriesId, ...card, name: "INES" });
  const context = JSON.parse(sendArgs.context);
  context.pages[0].width = 1080;
  const send = { ...sendArgs, text: "Rattache cette histoire à la série du lycée.",
    context: JSON.stringify({ ...context, webtoon: true }),
    workspace: { series: plan, chapter: JSON.stringify(emptyPlan), chapterNumber: 2,
      chapters: { published: 0, drafts: [1, 2], complete: true, attach: true, members } } };
  const id = await alice.mutation(agent.turns.send, send);
  if (typeof choice === "function") {
    const { matches } = await t.query(internal.agent.storySeries.lookup, { id, query: "lycee" });
    choice = choice(matches);
  }
  const calls = respond(...search ? [toolCalls(["searchSeries", { query: "lycee" }])] : [],
    toolCalls(["proposeSeries", choice]), answer);
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  const approve = { draftKey, id, scope: "collection", apply: true, series: { title, plan, targetId: seriesId, after: 3 } };
  const read = () => alice.query(api.comicSeries.getMine, { seriesId });
  const decide = (args = approve) => alice.mutation(agent.storyReview.decide, args);
  const project = () => alice.query(api.comicProjects.getMine, { projectId: first.projectId });
  return { ...instance, read, project, decide, turn, calls, approve, other, old, create, seriesId, members };
}

test("la recherche respecte le compte et le format, la validation conserve l’intrigue, les fiches et les numéros existants", async () => {
  const { t, turn, calls, bob, alice, read, decide, project, old, members, other, seriesId, approve } = await prepare();
  expect(turn.status).toBe("answered");
  const results = JSON.parse(routerText(calls[1].messages.find(m => m.tool_call_id === "call_searchSeries")));
  expect(results.matches).toMatchObject([{ title, summary: story.summary, chapterCount: 2 }]);
  for (const hidden of [seriesId, other._id, old, members[0].draftKey, members[0].projectId, "SECRET AUTRE", "Inès"])
    expect(JSON.stringify(results)).not.toContain(hidden);
  expect(turn.operations[0]).toMatchObject({ tool: "searchSeries", target: title, detail: "1 série consultée" });
  expect(turn.operations[1]).toMatchObject({ tool: "proposeSeries", target: title, detail: "Série existante · 2 chapitres à rattacher · À valider" });
  expect(turn.storyProposals[0].proposal.target).toMatchObject({ id: seriesId, title, after: 3 });
  expect((await project()).targetSeries).toBeUndefined();
  expect((await read()).draftNumbers).toHaveLength(1);
  await expect(bob.mutation(agent.storyReview.decide, approve)).rejects.toThrow("introuvable");
  await expect(decide({ ...approve, scope: ["collection"] })).rejects.toThrow("séparément");
  await expect(decide({ ...approve, series: { title, plan } })).rejects.toThrow("proposition");
  await expect(decide({ ...approve, series: { ...approve.series, targetId: other._id } })).rejects.toThrow("proposition");
  await expect(decide({ ...approve, series: { ...approve.series, after: 0 } })).rejects.toThrow("numéros");
  expect(await decide()).toBe(seriesId);
  expect(await decide()).toBe(seriesId);
  expect((await t.run(ctx => ctx.db.query("series").collect())).length).toBe(3);
  expect(await read()).toMatchObject({ title, chapterCount: 2, plot: story, plotRevision: 3,
    draftNumbers: [{ draftKey: old, number: 3 }, ...members.map(m => ({ draftKey: m.draftKey, number: m.number + 3 }))] });
  expect(await project()).toMatchObject({ revision: 2, targetSeries: seriesId });
  expect((await alice.query(agent.studio.get, { draftKey: old, seriesId })).cards).toMatchObject([{ name: "Inès" }]);
});

test("une tentative de création au même titre normalisé propose la série existante et le refus ne rattache rien", async () => {
  const { approve, project, read, decide, turn, seriesId } = await prepare({ search: false, choice: { title: " LE LYCEE  DES EVEILLES ! " } });
  expect(turn.storyProposals[0].proposal.target.id).toBe(seriesId);
  await decide({ ...approve, series: undefined, apply: false });
  await expect(decide()).rejects.toThrow("proposition");
  expect((await project()).targetSeries).toBeUndefined();
  expect((await read()).draftNumbers).toHaveLength(1);
});

test("une recherche ambiguë ou sans correspondance ne permet ni rattachement arbitraire ni création de secours", async () => {
  for (const options of [{ duplicate: true }, { choice: { title: "Inconnue", existing: true } },
    { choice: { title, existing: true, reference: "inventée" } }]) {
    const { turn, project } = await prepare(options);
    expect(turn.status).toBe("answered");
    expect(turn.storyProposals).toBeUndefined();
    expect((await project()).targetSeries).toBeUndefined();
    restoreMocks();
  }
});

test("deux titres identiques sont distingués par les extraits et la référence de cette demande", async () => {
  const { turn, decide, seriesId, state } = await prepare({ duplicate: true, choice(matches) {
    expect(matches).toHaveLength(2);
    expect(matches[0].reference).not.toBe(matches[1].reference);
    const match = matches.find(m => m.summary === story.summary);
    return { title: match.title, reference: match.reference, existing: true };
  } });
  expect(turn.storyProposals[0].proposal.target.id).toBe(seriesId);
  expect(await decide()).toBe(seriesId);
  expect((await state()).turns[0].storyProposals[0].proposal.createdId).toBeUndefined();
});

test("des fiches homonymes bloquent le rattachement sans être écrasées", async () => {
  const { decide, turn, project } = await prepare({ conflict: true });
  expect(turn.storyProposals[0].proposal.target.conflicts).toEqual(["Inès"]);
  await expect(decide()).rejects.toThrow("fiches");
  expect((await project()).targetSeries).toBeUndefined();
});

test("la destination est revérifiée au clic", async () => {
  const { t, seriesId, decide, project } = await prepare();
  await t.run(ctx => ctx.db.patch(seriesId, { chapterCount: 4 }));
  await expect(decide()).rejects.toThrow("changé");
  expect((await project()).targetSeries).toBeUndefined();
});

test("la création est bloquée si la série a été créée entre la proposition et l’accord", async () => {
  const name = "Le registre";
  const { approve, decide, create, alice, project } = await prepare({ choice: { title: name } });
  await create(alice, { title: name });
  await expect(decide({ ...approve, series: { title: name, plan } })).rejects.toThrow("existe déjà");
  expect((await project()).targetSeries).toBeUndefined();
});
